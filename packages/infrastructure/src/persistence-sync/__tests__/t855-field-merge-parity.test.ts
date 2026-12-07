// @vitest-environment node
import {
    REMINDER_GROUP_FIELDS as REMINDER_GROUP_FIELDS_FOR_PARITY,
    isAbsentStamp,
    isTombstoned
} from '@nao-todo/domain-task/src/domain/policies'
import { describe, expect, it } from 'vite-plus/test'
import type { FieldMergeInput } from '../field-merge'
import { mergeBusinessFields } from '../field-merge'
import {
    isAbsentStamp as legacyIsAbsentStamp,
    legacyMergeBusinessFields as legacyMerge
} from './fixtures/legacy-field-merge'

/**
 * T855 / C2 出口硬判据 —— **parity harness**
 *
 * 同一 fixture 矩阵分别跑 `ef72ef40^`（07a171d7）冻结的旧 `mergeBusinessFields` 与新适配器，
 * 断言 `merged` 与 `conflicts` **逐字相等**（`toStrictEqual` + JSON 字符串双重口径）。
 *
 * 矩阵覆盖：标量三方全组合（含无基准 / 空哨兵 / `0` / `false` / `'none'`）、标签并集、
 * 归档优先、提醒四字段原子组、服务端 owned、`sortId`、墓碑剔除、元数据剔除、
 * `fields` 缺省、`mode='lww'` 两个方向。
 */

type Winner = 'local' | 'remote'

const buildMatrix = (): FieldMergeInput[] => {
    const matrix: FieldMergeInput[] = []
    const winners: Winner[] = ['local', 'remote']

    // B1 标量：base 缺省 / 缺该键 / 有值 × R × L（含空哨兵与非常规布尔值）
    const bases: (Record<string, unknown> | undefined)[] = [
        undefined,
        {},
        { name: 'A' },
        { name: 1 }
    ]
    const remoteValues: unknown[] = ['A', 'R', null, '', 0, false]
    const localValues: unknown[] = ['A', 'L', null, '', 0, true]
    for (const base of bases) {
        for (const remote of remoteValues) {
            for (const local of localValues) {
                for (const lwwWinner of winners) {
                    matrix.push({
                        base,
                        remote: { name: remote },
                        local: { name: local },
                        fields: ['name'],
                        lwwWinner
                    })
                }
            }
        }
    }

    // B3 标签：并集 / 去重 / 双向删除不复活 / 顺序差异 / 空哨兵 / 无基准
    const tagBases: (Record<string, unknown> | undefined)[] = [
        undefined,
        {},
        { tags: [] },
        { tags: ['a', 'b'] }
    ]
    const tagRemote: unknown[][] = [[], ['a'], ['b', 'a'], ['r'], ['a', 'b']]
    const tagLocal: unknown[][] = [[], ['a'], ['a', 'b'], ['l'], ['b']]
    for (const base of tagBases) {
        for (const remote of tagRemote) {
            for (const local of tagLocal) {
                for (const lwwWinner of winners) {
                    matrix.push({
                        base,
                        remote: { tags: remote },
                        local: { tags: local },
                        fields: ['tags'],
                        lwwWinner
                    })
                }
            }
        }
    }

    // B4 归档：任一侧非空取非空 / 同空 / 同非空冲突 / null ≡ '' ≡ undefined
    const archiveBases: (Record<string, unknown> | undefined)[] = [
        undefined,
        {},
        { archivedAt: null },
        { archivedAt: 't1' }
    ]
    const archiveValues: unknown[] = [null, '', undefined, 't1', 't2']
    for (const base of archiveBases) {
        for (const remote of archiveValues) {
            for (const local of archiveValues) {
                for (const lwwWinner of winners) {
                    matrix.push({
                        base,
                        remote: { archivedAt: remote },
                        local: { archivedAt: local },
                        fields: ['archivedAt'],
                        lwwWinner
                    })
                }
            }
        }
    }

    // B2 提醒组：整组原子（仅一侧改 / 双方改不同字段 / 同值 / 基缺失）
    const remindBase = {
        remindAt: null,
        remindRepeat: 'none',
        remindTime: '09:00',
        remindWeekdays: [] as number[]
    }
    const remindVariants = [
        remindBase,
        { ...remindBase, remindTime: '08:00' },
        { ...remindBase, remindRepeat: 'weekly', remindWeekdays: [1, 3, 5] },
        { ...remindBase, remindRepeat: 'daily', remindTime: '08:00', remindWeekdays: [2] },
        { ...remindBase, remindAt: '2026-05-05T00:00:00.000Z' }
    ]
    const remindFields = REMINDER_GROUP_FIELDS_FOR_PARITY
    for (const base of [undefined, remindBase]) {
        for (const remote of remindVariants) {
            for (const local of remindVariants) {
                for (const lwwWinner of winners) {
                    matrix.push({
                        base,
                        remote,
                        local,
                        fields: [...remindFields],
                        lwwWinner
                    })
                }
            }
        }
    }

    // 协议特例：服务端 owned / sortId / 墓碑剔除 / 元数据剔除 / fields 缺省
    matrix.push(
        {
            base: { checkItemCount: 1 },
            remote: { checkItemCount: 5, commentCount: 2, subtaskCount: 3 },
            local: { checkItemCount: 9, commentCount: 0, subtaskCount: 0 },
            fields: ['checkItemCount', 'commentCount', 'subtaskCount']
        },
        {
            remote: { checkItemCount: 5 },
            local: { checkItemCount: 9 },
            fields: ['checkItemCount']
        },
        { base: { sortId: 0 }, remote: { sortId: 42 }, local: { sortId: 0 }, fields: ['sortId'] },
        { base: { sortId: 10 }, remote: { sortId: 10 }, local: { sortId: 20 }, fields: ['sortId'] },
        {
            base: { sortId: 10 },
            remote: { sortId: 20 },
            local: { sortId: 0 },
            fields: ['sortId'],
            lwwWinner: 'remote'
        },
        {
            base: { deletedAt: null, name: 'A' },
            remote: { deletedAt: '2026-02-02T00:00:00.000Z', name: 'R' },
            local: { deletedAt: null, name: 'L' },
            fields: ['deletedAt', 'name']
        },
        {
            base: { name: 'A', updatedAt: 't1', syncedServerUpdatedAt: 'b1' },
            remote: { name: 'R', id: 'x', userId: 'u', revision: 2, deletedAt: null },
            local: { name: 'L', updatedAt: 't2', baseUpdatedAt: 'b2' }
        },
        {
            base: { name: 'A' },
            remote: { name: 'R' },
            local: { name: 'L' },
            fields: ['name', 'fieldBase', 'syncedServerUpdatedAt', 'revision']
        },
        { base: {}, remote: {}, local: {}, fields: ['description'] },
        {
            base: { name: 'A', tags: ['a'], priority: 'medium' },
            remote: { name: 'R', tags: ['a', 'r'], priority: 'low' },
            local: { name: 'L', tags: ['a', 'l'], priority: 'high' },
            fields: ['name', 'tags', 'priority']
        }
    )

    // mode='lww'：同一函数整行退化（两方向 + 与 merge 模式对照）
    const lwwBase = { name: 'A', description: 'A-desc', priority: 'medium' }
    const lwwRemote = { name: 'R-name', description: 'R-desc', priority: 'low' }
    const lwwLocal = { name: 'L-name', description: 'L-desc', priority: 'high' }
    for (const lwwWinner of winners) {
        matrix.push(
            {
                base: lwwBase,
                remote: lwwRemote,
                local: lwwLocal,
                fields: ['name', 'description', 'priority'],
                mode: 'lww',
                lwwWinner
            },
            {
                remote: lwwRemote,
                local: lwwLocal,
                fields: ['name', 'description', 'priority', 'deletedAt', 'revision'],
                mode: 'lww',
                lwwWinner
            }
        )
    }

    return matrix
}

const MATRIX = buildMatrix()

describe('T855 / parity：旧实现 vs 新适配器', () => {
    it(`矩阵 ${MATRIX.length} 条 fixture 的 merged / conflicts 逐字相等`, () => {
        expect(MATRIX.length).toBeGreaterThanOrEqual(800)
        const diffs: string[] = []
        for (const [index, input] of MATRIX.entries()) {
            const actual = mergeBusinessFields(structuredClone(input))
            const expected = legacyMerge(structuredClone(input))
            try {
                expect(actual).toStrictEqual(expected)
                expect(JSON.stringify(actual.merged)).toBe(JSON.stringify(expected.merged))
                expect(JSON.stringify(actual.conflicts)).toBe(JSON.stringify(expected.conflicts))
            } catch {
                diffs.push(`#${index}: ${JSON.stringify(input)}`)
            }
        }
        expect(diffs).toEqual([])
    })
})

describe('T858 / B5 三态 parity（墓碑谓词漂移可见性 · O2 收口）', () => {
    const states = ['', null, undefined, '2026-12-04T00:00:00.000Z'] as const

    it("旧快照自带谓词 × 现行 domain 谓词：'' / null / ISO 各自一致", () => {
        for (const state of states) {
            expect(legacyIsAbsentStamp(state)).toBe(isAbsentStamp(state))
            expect(!legacyIsAbsentStamp(state)).toBe(isTombstoned({ deletedAt: state }))
        }
    })
})