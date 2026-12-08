// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import {
    createSyncedTask,
    makeServer,
    makeService,
    patchLocal,
    readJournal,
    readLocal,
    resetLocalState
} from './t675-field-merge-harness'

/**
 * T675 / 字段类型规则（ADR D4「提醒组按组原子」，PM 提醒项） —— 四个提醒字段
 * `remindAt` / `remindRepeat` / `remindTime` / `remindWeekdays` 语义耦合，必须**整组**裁决：
 * 逐字段合并会产出「我的时刻 + 对方的重复规则」这类非法组合。
 *
 * - 用例 A（现状必红）：组内只有对方改、我改的是**组外**字段 ⇒ 组整体取对方、0 记账；
 * - 用例 B（护栏）：组内双方都改 ⇒ 1 条 + 结果**整组**取一方（不得混搭）。
 * - 用例 C（T428 护栏）：组内**双方各改不同字段** ⇒ 1 条 + 整组取一方（⛔ 不得逐字段混搭）；
 *   作用域 = 提醒组（四字段），非单字段。
 */

const REMIND_GROUP = ['remindAt', 'remindRepeat', 'remindTime', 'remindWeekdays'] as const

describe('T675 / 提醒四字段按组原子', () => {
    beforeEach(resetLocalState)

    it('提醒组：我改组外字段、对方改整组 ⇒ 组整体取对方 + 0 条', async () => {
        const server = makeServer()
        const id = await createSyncedTask(server, {
            remindRepeat: 'none',
            remindTime: '09:00',
            remindWeekdays: []
        })

        await patchLocal(id, { name: 'B-name' })
        server.setRemote(id, {
            remindRepeat: 'weekly',
            remindTime: '09:00',
            remindWeekdays: [1, 3, 5]
        })

        await makeService(server).pullAll()

        // 现状红：A1 本地胜不合并 ⇒ 记 1 条 + 对方的整组提醒丢失
        expect(await readJournal()).toHaveLength(0)
        const after = await readLocal(id)
        expect(after.name).toBe('B-name')
        expect({
            remindRepeat: after.remindRepeat,
            remindTime: after.remindTime,
            remindWeekdays: after.remindWeekdays
        }).toEqual({ remindRepeat: 'weekly', remindTime: '09:00', remindWeekdays: [1, 3, 5] })
    })

    it('提醒组：组内双方都改 ⇒ 1 条 + 整组取一方（不得混搭）（护栏）', async () => {
        const server = makeServer()
        const id = await createSyncedTask(server, {
            remindRepeat: 'none',
            remindTime: '09:00',
            remindWeekdays: []
        })

        await patchLocal(id, {
            remindRepeat: 'daily',
            remindTime: '08:00',
            remindWeekdays: [1]
        })
        server.setRemote(id, {
            remindRepeat: 'weekly',
            remindTime: '09:00',
            remindWeekdays: [1, 3, 5]
        })

        await makeService(server).pullAll()

        expect(await readJournal()).toHaveLength(1)
        const after = await readLocal(id)
        // 既有裁决（pull-local-wins）= 整组取本地 ⇒ 断言「整组 == 我这一侧」，⛔ 不接受混合组合
        expect({
            remindRepeat: after.remindRepeat,
            remindTime: after.remindTime,
            remindWeekdays: after.remindWeekdays
        }).toEqual({ remindRepeat: 'daily', remindTime: '08:00', remindWeekdays: [1] })
    })

    it('提醒组：组内各改一个不同字段 ⇒ 1 条 + 整组取一方（⛔ 不得逐字段混搭）', async () => {
        const server = makeServer()
        const id = await createSyncedTask(server, {
            remindRepeat: 'none',
            remindTime: '09:00',
            remindWeekdays: []
        })

        // 作用域 = 提醒组（四字段）：我只改组内 remindTime，对方只改组内 remindRepeat。
        // 逐字段合并时这两个字段会各自「干净」合并成功（L==B ⇒ R / R==B ⇒ L），静默产出
        // 「我的时刻 + 对方的重复规则」这一非法组合；整组原子裁决必须只记 1 条并整组取一方。
        await patchLocal(id, { remindTime: '08:00' })
        server.setRemote(id, { remindRepeat: 'weekly' })
        // 「我方一侧」的整组快照（pull 前的本地值）：断言落库结果四字段逐字等于它
        const localSide = await readLocal(id)

        await makeService(server).pullAll()

        const entries = await readJournal()
        // ① 冲突 **1 条**（整组是一个裁决单元，不是按字段各记一条）
        expect(entries, '提醒组冲突条数：整组应记 1 条').toHaveLength(1)
        // 整组冲突 ⇒ conflictFields 含组内四字段；逐字段实现下我/对方各改的字段都会
        // 各自合并成功 ⇒ 0 条、conflictFields 为空
        expect([...(entries[0]!.conflictFields ?? [])].sort()).toEqual([...REMIND_GROUP].sort())

        const after = await readLocal(id)
        // ② 落库结果四字段**全部来自同一方**（本地胜 ⇒ 整组逐字等于我方快照）
        expect({
            remindAt: after.remindAt,
            remindRepeat: after.remindRepeat,
            remindTime: after.remindTime,
            remindWeekdays: after.remindWeekdays
        }).toEqual({
            remindAt: localSide.remindAt,
            remindRepeat: localSide.remindRepeat,
            remindTime: localSide.remindTime,
            remindWeekdays: localSide.remindWeekdays
        })
        // ③ 点出具体失败形态：重复规则若取了对方的 'weekly'，就是逐字段混搭
        expect(
            after.remindRepeat,
            '提醒组被逐字段混搭：我的 remindTime + 对方的 remindRepeat'
        ).toBe('none')
    })
})