/**
 * 归档优先判定（B4 · 纯业务规则）
 *
 * @description 任一侧非空、另一侧为空 ⇒ 取**非空**（归档胜）；两侧同为空 / 同非空 ⇒ 落标量三方。
 *              归档语义见 ADR `2026-09-24-project-archive`，属业务软状态。
 *              纯函数：无 IO / 无日志 / 无 `Date.now()` / 零 infrastructure import。
 *
 * @see docs/reports/2026-12-04-p3a-sync-policy-spec.md §一 B4
 */

import { isAbsentStamp } from './tombstone'
import {
    resolveScalarField,
    type FieldDecision,
    type MergeWinner,
    type ValuesEqual
} from './field-merge'

export const resolveArchivedAt = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    winner: MergeWinner
    equals?: ValuesEqual
}): FieldDecision => {
    const remoteValue = input.remote.archivedAt as string | null | undefined
    const localValue = input.local.archivedAt as string | null | undefined
    const remoteAbsent = isAbsentStamp(remoteValue)
    const localAbsent = isAbsentStamp(localValue)
    if (remoteAbsent !== localAbsent) {
        return { value: remoteAbsent ? localValue : remoteValue, conflict: false }
    }
    return resolveScalarField({
        base: input.base,
        remote: input.remote,
        local: input.local,
        field: 'archivedAt',
        winner: input.winner,
        equals: input.equals
    })
}