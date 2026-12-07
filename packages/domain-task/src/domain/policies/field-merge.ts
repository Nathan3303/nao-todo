/**
 * 标量三方合并判定（B1 · 纯业务规则）
 *
 * @description 四律（PRD `R-2`）：`R==B ⇒ L` · `L==B ⇒ R` · `R==L ⇒ 取其一` ·
 *              三者两两不等 ⇒ 冲突；**基准缺失 ⇒ 保守冲突**（不猜测合并）。
 *              纯函数：无 IO / 无日志 / 无 `Date.now()` / 零 infrastructure import；
 *              判等默认 kernel `valuesEqual`（唯一口径），可由调用方注入。
 *
 * @see docs/reports/2026-12-04-p3a-sync-policy-spec.md §一 B1
 */

import { valuesEqual } from '@nao-todo/kernel'

/** 冲突取值方向 / 整行赢家 */
export type MergeWinner = 'local' | 'remote'

/** 单字段判决：取值 + 是否冲突 */
export interface FieldDecision {
    value: unknown
    conflict: boolean
}

/** 判等函数（默认 kernel `valuesEqual`） */
export type ValuesEqual = (a: unknown, b: unknown) => boolean

/** 自有键判定（`base` 可能是不含该字段的稀疏记录） */
export const hasOwn = (record: Record<string, unknown>, field: string): boolean =>
    Object.prototype.hasOwnProperty.call(record, field)

/** 标量 / 枚举 / 布尔 / 时间 / 引用的三方判决 */
export const resolveScalarField = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    field: string
    winner: MergeWinner
    equals?: ValuesEqual
}): FieldDecision => {
    const equals = input.equals ?? valuesEqual
    const remoteValue = input.remote[input.field]
    const localValue = input.local[input.field]
    // R==L ⇒ 取其一（本地形状优先，避免无意义写）
    if (equals(remoteValue, localValue)) return { value: localValue, conflict: false }
    // 无基准 ⇒ 保守冲突
    if (!input.base || !hasOwn(input.base, input.field)) {
        return { value: input.winner === 'remote' ? remoteValue : localValue, conflict: true }
    }
    const baseValue = input.base[input.field]
    if (equals(remoteValue, baseValue)) return { value: localValue, conflict: false } // R==B ⇒ L
    if (equals(localValue, baseValue)) return { value: remoteValue, conflict: false } // L==B ⇒ R
    return { value: input.winner === 'remote' ? remoteValue : localValue, conflict: true }
}