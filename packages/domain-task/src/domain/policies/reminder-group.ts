/**
 * 提醒四字段原子组判定（B2 · 纯业务规则）
 *
 * @description 提醒四字段语义耦合：逐字段合并会产出「我的时刻 + 对方的重复规则」这类非法组合。
 *              **组内原子裁决** —— 仅一侧改 ⇒ 整组取该侧；两侧都改且值不同 ⇒ 整组冲突（取 winner，
 *              ⛔ 不得逐字段混搭）；都未改 / 两侧改成同值 ⇒ 整组取 `R`。
 *              纯函数：无 IO / 无日志 / 无 `Date.now()` / 零 infrastructure import。
 *
 * @see docs/reports/2026-12-04-p3a-sync-policy-spec.md §一 B2
 */

import { valuesEqual } from '@nao-todo/kernel'
import { hasOwn, type MergeWinner, type ValuesEqual } from './field-merge'

/** 提醒组字段（ADR D4；⛔ 不要为单个字段单独接线） */
export const REMINDER_GROUP_FIELDS: readonly string[] = [
    'remindAt',
    'remindRepeat',
    'remindTime',
    'remindWeekdays'
]

export const mergeReminderGroup = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    /** 本次合并域里实际存在的组内字段（已剔除忽略集 / 墓碑） */
    fields: readonly string[]
    winner: MergeWinner
    equals?: ValuesEqual
}): { values: Record<string, unknown>; conflict: boolean } => {
    const equals = input.equals ?? valuesEqual
    const changedBy = (side: Record<string, unknown>, field: string): boolean =>
        !input.base || !hasOwn(input.base, field) || !equals(side[field], input.base![field])
    const remoteChanged = input.fields.some((field) => changedBy(input.remote, field))
    const localChanged = input.fields.some((field) => changedBy(input.local, field))
    const pick = (side: Record<string, unknown>): Record<string, unknown> => {
        const values: Record<string, unknown> = {}
        for (const field of input.fields) values[field] = side[field]
        return values
    }
    if (localChanged && remoteChanged) {
        // 两侧都改：值相同 ⇒ 视为无差异（取 R）；不同 ⇒ 整组冲突（不逐字段拼装）
        const same = input.fields.every((field) => equals(input.remote[field], input.local[field]))
        if (same) return { values: pick(input.remote), conflict: false }
        return {
            values: pick(input.winner === 'remote' ? input.remote : input.local),
            conflict: true
        }
    }
    if (localChanged) return { values: pick(input.local), conflict: false }
    if (remoteChanged) return { values: pick(input.remote), conflict: false }
    return { values: pick(input.remote), conflict: false }
}