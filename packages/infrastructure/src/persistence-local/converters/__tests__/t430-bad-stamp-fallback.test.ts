import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { TaskEntity } from '@nao-todo/domain-task'
import { cryptoService } from '../../crypto/crypto-service'
import { localDatabase } from '../../db/local-database'
import { localSession } from '../../session/local-session'
import {
    clearStructuredLog,
    readStructuredLog,
    STRUCTURED_LOG_EVENTS
} from '../../../observability/structured-log'
import { taskEntityToRecord } from '../task'

/**
 * `#430`：记录层索引戳字段**非字符串坏值**兜底（先红后绿）
 *
 * 口径（PM 已定，用户可否决）：
 *  - 时间戳字段（`deletedAt` / `archivedAt` / `givenUpAt`）只保留 `''` 或**可被 `Date.parse`
 *    的字符串**；`number` / `object` / `boolean` / 空白串 / `'null'` 等假字符串 / 非法日期 ⇒ `''`。
 *  - `parentTaskId` 只要求**非空字符串**（ID 无日期语义；`'2026-13-01…'` 这类日期形态的串也保留）。
 *  - 归一**不抛**（同步/迁移路径抛错会打断用户同步），坏值走结构化告警；**每进程每字段一次**。
 *
 * 先红证据：把 converter 改回 `value ?? ''`（仅归一 null/undefined）⇒ 本文件坏值用例必红；
 * 变异证据：告警去掉「每字段一次」去重 ⇒ 重复告警用例必红。
 */

const ISO = '2026-01-01T00:00:00.000Z'

const setup = async (userId = 'test-user') => {
    await localDatabase.tasks.clear()
    await localDatabase.meta.clear()
    cryptoService.lock()
    localSession.setCurrentUserId(userId)
    await cryptoService.setup(userId, 'test-password')
}

/** 构造实体后按需注入坏值（实体字段类型是 string，坏值只能从运行期注入） */
const makeEntity = (fields: Record<string, unknown> = {}): TaskEntity => {
    const entity = new TaskEntity(
        't-430',
        ISO,
        ISO,
        null,
        '',
        '任务',
        '描述',
        'todo',
        'medium',
        '',
        '',
        'p-1',
        [],
        null,
        null,
        null,
        '',
        'none',
        '',
        [],
        0,
        0,
        0,
        0
    )
    Object.assign(entity, fields)
    return entity
}

const stampEvents = () =>
    readStructuredLog().filter(
        (entry) => entry.event === STRUCTURED_LOG_EVENTS.TASK_RECORD_STAMP_NORMALIZED
    )

describe('#430 告警：每进程每字段只报一次', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    beforeEach(async () => {
        await setup()
    })
    afterEach(() => {
        warnSpy.mockClear()
    })

    it('四个字段各触发一次（含字段名 + 实际类型），同字段第二次坏值不再重复', async () => {
        clearStructuredLog()

        const first = await taskEntityToRecord(
            makeEntity({ parentTaskId: '   ', deletedAt: 42, archivedAt: {}, givenUpAt: true }),
            'test-user'
        )
        expect(first.parentTaskId).toBe('')
        expect(first.deletedAt).toBe('')
        expect(first.archivedAt).toBe('')
        expect(first.givenUpAt).toBe('')

        const events = stampEvents()
        expect(events).toHaveLength(4)
        const byField = Object.fromEntries(
            events.map((entry) => [entry.fields.field, entry.fields.valueType])
        )
        expect(byField).toEqual({
            parentTaskId: 'string',
            deletedAt: 'number',
            archivedAt: 'object',
            givenUpAt: 'boolean'
        })
        expect(warnSpy).toHaveBeenCalledTimes(4)

        // 同字段第二次坏值（换不同类型）⇒ 不新增日志 / 不新增 console 输出
        await taskEntityToRecord(
            makeEntity({ parentTaskId: 7, deletedAt: '   ', archivedAt: 'garbage', givenUpAt: {} }),
            'test-user'
        )
        expect(stampEvents()).toHaveLength(4)
        expect(warnSpy).toHaveBeenCalledTimes(4)
    })
})

describe('#430 坏值归一为 空串', () => {
    beforeEach(async () => {
        await setup()
    })

    const BAD_VALUES: unknown[] = [42, {}, true, '   ', '2026-13-01T00:00:00.000Z']

    it('时间戳字段（deletedAt / archivedAt / givenUpAt）：非字符串 / 空白 / 非法日期 ⇒ ""', async () => {
        for (const value of BAD_VALUES) {
            for (const field of ['deletedAt', 'archivedAt', 'givenUpAt'] as const) {
                const record = await taskEntityToRecord(makeEntity({ [field]: value }), 'test-user')
                expect(record[field], `${field} ← ${JSON.stringify(value)}`).toBe('')
            }
        }
    })

    it('时间戳字段：假字符串 `null` / `undefined` / `NaN` ⇒ ""', async () => {
        for (const fake of ['null', 'undefined', 'NaN']) {
            for (const field of ['deletedAt', 'archivedAt', 'givenUpAt'] as const) {
                const record = await taskEntityToRecord(makeEntity({ [field]: fake }), 'test-user')
                expect(record[field], `${field} ← '${fake}'`).toBe('')
            }
        }
    })

    it('parentTaskId：非字符串 / 空白串 ⇒ ""', async () => {
        for (const value of [42, {}, true, '   ']) {
            const record = await taskEntityToRecord(
                makeEntity({ parentTaskId: value }),
                'test-user'
            )
            expect(record.parentTaskId, JSON.stringify(value)).toBe('')
        }
    })

    it('parentTaskId：非空字符串按「只要求字符串」保留（无日期语义，不改写）', async () => {
        for (const value of ['task-parent-1', '2026-13-01T00:00:00.000Z', 'null']) {
            const record = await taskEntityToRecord(
                makeEntity({ parentTaskId: value }),
                'test-user'
            )
            expect(record.parentTaskId).toBe(value)
        }
    })
})

describe('#430 合法值保真', () => {
    beforeEach(async () => {
        await setup()
    })

    it('空值（null / undefined / ""）归一为 ""，不告警', async () => {
        clearStructuredLog()
        const record = await taskEntityToRecord(
            makeEntity({ parentTaskId: '', deletedAt: null, archivedAt: null, givenUpAt: null }),
            'test-user'
        )
        expect(record.parentTaskId).toBe('')
        expect(record.deletedAt).toBe('')
        expect(record.archivedAt).toBe('')
        expect(record.givenUpAt).toBe('')
        expect(stampEvents()).toHaveLength(0)
    })

    it('合法 ISO（Z / +08:00 时区）与非空 parentTaskId 原样保留', async () => {
        const record = await taskEntityToRecord(
            makeEntity({
                parentTaskId: 'task-parent-1',
                deletedAt: '2026-01-01T00:00:00.000Z',
                archivedAt: '2026-01-01T00:00:00+08:00',
                givenUpAt: '2026-01-01T00:00:00+08:00'
            }),
            'test-user'
        )
        expect(record.parentTaskId).toBe('task-parent-1')
        expect(record.deletedAt).toBe('2026-01-01T00:00:00.000Z')
        expect(record.archivedAt).toBe('2026-01-01T00:00:00+08:00')
        expect(record.givenUpAt).toBe('2026-01-01T00:00:00+08:00')
    })
})