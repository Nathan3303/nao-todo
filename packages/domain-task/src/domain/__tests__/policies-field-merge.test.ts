import { describe, expect, it } from 'vite-plus/test'
import {
    REMINDER_GROUP_FIELDS,
    mergeReminderGroup,
    mergeTagSet,
    resolveArchivedAt,
    resolveScalarField
} from '../policies'

/**
 * T855 / C2 —— 领域侧纯函数直测（AC8 本意：判定必须**脱离 infra** 可单测）
 *
 * 口径 = `docs/reports/2026-12-04-p3a-sync-policy-spec.md` §一 B1–B4 边界表 +
 * `t677-field-merge-core` 的等价矩阵。本文件只 import 本包内策略，⛔ 不 import infrastructure。
 */

const scalar = (
    base: Record<string, unknown> | undefined,
    remote: unknown,
    local: unknown,
    winner: 'local' | 'remote' = 'local'
): ReturnType<typeof resolveScalarField> =>
    resolveScalarField({ base, remote: { x: remote }, local: { x: local }, field: 'x', winner })

describe('T855 / B1 标量三方（§一 B1 边界表）', () => {
    it('R==B ⇒ 取 L', () => {
        expect(scalar({ x: 1 }, 1, 2)).toEqual({ value: 2, conflict: false })
    })

    it('L==B ⇒ 取 R', () => {
        expect(scalar({ x: 1 }, 2, 1)).toEqual({ value: 2, conflict: false })
    })

    it('R==L ⇒ 取 L、不冲突', () => {
        expect(scalar({ x: 1 }, 2, 2)).toEqual({ value: 2, conflict: false })
    })

    it('三者两两不等 ⇒ 冲突、取 winner', () => {
        expect(scalar({ x: 1 }, 2, 3)).toEqual({ value: 3, conflict: true })
        expect(scalar({ x: 1 }, 2, 3, 'remote')).toEqual({ value: 2, conflict: true })
    })

    it('无基准且 R≠L ⇒ 保守冲突', () => {
        expect(scalar(undefined, 2, 3)).toEqual({ value: 3, conflict: true })
        expect(scalar({}, 2, 3)).toEqual({ value: 3, conflict: true })
    })

    it('空哨兵：null × "" ⇒ 互等、不冲突', () => {
        expect(scalar({ x: 1 }, null, '')).toEqual({ value: '', conflict: false })
    })

    it('0 / false 不是空值 ⇒ 判不等、冲突', () => {
        expect(scalar({ x: 1 }, 0, false)).toEqual({ value: false, conflict: true })
    })

    it('大小写不同 ⇒ 不等价、冲突', () => {
        expect(scalar(undefined, 'Nao', 'nao')).toEqual({ value: 'nao', conflict: true })
    })

    it("'none' 不再通配空串（kernel 口径）", () => {
        expect(scalar(undefined, 'none', '')).toEqual({ value: '', conflict: true })
        expect(scalar(undefined, 'NONE', '')).toEqual({ value: '', conflict: true })
    })
})

describe('T855 / B2 提醒四字段原子组（§一 B2 边界例）', () => {
    const base = {
        remindAt: null,
        remindRepeat: 'none',
        remindTime: '09:00',
        remindWeekdays: [] as number[]
    }
    const group = {
        base,
        fields: REMINDER_GROUP_FIELDS,
        winner: 'local' as const
    }

    it('我改组外字段、对方改整组 ⇒ 整组取对方、0 冲突', () => {
        const decision = mergeReminderGroup({
            ...group,
            remote: { ...base, remindRepeat: 'weekly', remindWeekdays: [1, 3, 5] },
            local: { ...base, remindTime: '09:00' }
        })
        expect(decision).toEqual({
            values: { ...base, remindRepeat: 'weekly', remindWeekdays: [1, 3, 5] },
            conflict: false
        })
    })

    it('组内双方改不同字段 ⇒ 1 条冲突 + 整组取一方（不混搭）', () => {
        const decision = mergeReminderGroup({
            ...group,
            remote: { ...base, remindRepeat: 'weekly', remindWeekdays: [1, 3, 5] },
            local: { ...base, remindTime: '08:00' }
        })
        expect(decision.conflict).toBe(true)
        expect(decision.values).toEqual({ ...base, remindTime: '08:00' })
    })

    it('双方改成同值 ⇒ 整组取 R、0 冲突', () => {
        const changed = { ...base, remindRepeat: 'daily', remindTime: '08:00', remindWeekdays: [2] }
        expect(mergeReminderGroup({ ...group, remote: changed, local: { ...changed } })).toEqual({
            values: changed,
            conflict: false
        })
    })

    it('基缺失 ⇒ 两侧都有值即视为都改 ⇒ 冲突（保守）', () => {
        const decision = mergeReminderGroup({
            base: undefined,
            remote: { ...base, remindTime: '08:00' },
            local: base,
            fields: REMINDER_GROUP_FIELDS,
            winner: 'remote'
        })
        expect(decision.conflict).toBe(true)
        expect(decision.values).toEqual({ ...base, remindTime: '08:00' })
    })

    it("'none' 的 wire 归一不在领域侧（'none' × '' 判不等 ⇒ 冲突）", () => {
        const decision = mergeReminderGroup({
            base: { ...base, remindRepeat: 'daily' },
            remote: { ...base, remindRepeat: 'none' },
            local: { ...base, remindRepeat: '' },
            fields: ['remindRepeat'],
            winner: 'local'
        })
        expect(decision.conflict).toBe(true)
    })
})

describe('T855 / B3 标签集合并集（§一 B3 边界例）', () => {
    const tags = (
        base: Record<string, unknown> | undefined,
        remote: unknown[],
        local: unknown[],
        winner: 'local' | 'remote' = 'local'
    ): ReturnType<typeof mergeTagSet> =>
        mergeTagSet({ base, remote: { tags: remote }, local: { tags: local }, winner })

    it('双方各加一个 ⇒ 并集、我的在前', () => {
        expect(tags({ tags: [] }, ['#紧急'], ['#工作'])).toEqual({
            value: ['#工作', '#紧急'],
            conflict: false
        })
    })

    it('同一标签双方都加 ⇒ 去重、0 冲突', () => {
        expect(tags({ tags: [] }, ['#a'], ['#a'])).toEqual({ value: ['#a'], conflict: false })
    })

    it('我删的标签不复活', () => {
        expect(tags({ tags: ['a', 'b'] }, ['a', 'b'], ['b'])).toEqual({
            value: ['b'],
            conflict: false
        })
    })

    it('对方删的标签不复活', () => {
        expect(tags({ tags: ['a', 'b'] }, ['b'], ['a', 'b'])).toEqual({
            value: ['b'],
            conflict: false
        })
    })

    it('顺序不同、集合相同 ⇒ 取我的顺序、幂等', () => {
        const first = tags({ tags: ['a', 'b'] }, ['b', 'a'], ['a', 'b'])
        expect(first).toEqual({ value: ['a', 'b'], conflict: false })
        expect(tags({ tags: ['a', 'b'] }, ['b', 'a'], ['a', 'b'])).toEqual(first)
    })

    it('[] × null ⇒ 两边都空 ⇒ 相等', () => {
        expect(tags({ tags: ['a'] }, [], null as unknown as unknown[])).toEqual({
            value: [],
            conflict: false
        })
    })

    it('无基准且 R≠L ⇒ 保守冲突（并集不适用）', () => {
        expect(tags(undefined, ['r'], ['l'])).toEqual({ value: ['l'], conflict: true })
    })
})

describe('T855 / B4 归档优先（§一 B4 边界例）', () => {
    const archive = (
        base: Record<string, unknown> | undefined,
        remote: unknown,
        local: unknown,
        winner: 'local' | 'remote' = 'local'
    ): ReturnType<typeof resolveArchivedAt> =>
        resolveArchivedAt({
            base,
            remote: { archivedAt: remote },
            local: { archivedAt: local },
            winner
        })

    it('远端归档 × 本地未归档 ⇒ 取 R、0 冲突', () => {
        expect(archive({ archivedAt: null }, '2026-02-03T00:00:00.000Z', null)).toEqual({
            value: '2026-02-03T00:00:00.000Z',
            conflict: false
        })
    })

    it('我取消归档 × 远端仍归档 ⇒ 归档优先取 R（三方律会误取 L）', () => {
        expect(
            archive({ archivedAt: '2026-01-01T00:00:00.000Z' }, '2026-01-01T00:00:00.000Z', null)
        ).toEqual({
            value: '2026-01-01T00:00:00.000Z',
            conflict: false
        })
    })

    it('我归档 × 远端取消归档 ⇒ 归档优先取 L', () => {
        expect(
            archive({ archivedAt: '2026-01-01T00:00:00.000Z' }, null, '2026-01-01T00:00:00.000Z')
        ).toEqual({
            value: '2026-01-01T00:00:00.000Z',
            conflict: false
        })
    })

    it('两侧同空 ⇒ 落标量三方（R==L 取其一）', () => {
        expect(archive({ archivedAt: null }, '', null)).toEqual({ value: null, conflict: false })
    })

    it('两侧都非空且不同 + 基准已知 ⇒ 三方冲突', () => {
        expect(
            archive({ archivedAt: null }, '2026-01-01T00:00:00.000Z', '2026-02-02T00:00:00.000Z')
        ).toEqual({ value: '2026-02-02T00:00:00.000Z', conflict: true })
    })

    it('null / "" / undefined 三者互等（空时间戳口径）', () => {
        expect(archive(undefined, null, '')).toEqual({ value: '', conflict: false })
        expect(archive(undefined, '', undefined)).toEqual({ value: undefined, conflict: false })
    })
})