/**
 * 字段级三方合并适配器（T677 · P3a `T855`）—— 判定已上移
 * `@nao-todo/domain-task/src/domain/policies`（纯函数、零 infra）；
 * 本文件只做编排，协议侧配置见 `field-merge-protocol`（公共名在此 re-export，路径不变）。
 */
import {
    mergeReminderGroup,
    mergeTagSet,
    resolveArchivedAt,
    resolveScalarField
} from '@nao-todo/domain-task/src/domain/policies'
import {
    SERVER_OWNED_FIELDS,
    SORT_FIELD,
    groupOf,
    isExcludedField,
    resolveFields,
    type FieldMergeInput,
    type FieldMergeResult
} from './field-merge-protocol'

export {
    FIELD_GROUPS,
    FIELD_MERGE_MODE_KEY,
    SERVER_OWNED_FIELDS,
    isMergeDomainField,
    resolveMergeMode,
    type FieldMergeInput,
    type FieldMergeResult,
    type MergeMode,
    type MergeWinner
} from './field-merge-protocol'

/**
 * 字段级三方合并（协议适配 + 领域判定编排）
 * @returns `merged`（只含合并域字段）+ `conflicts`（按 `fields` 顺序）
 */
export const mergeBusinessFields = (input: FieldMergeInput): FieldMergeResult => {
    const { base, remote, local, mode = 'merge', lwwWinner = 'local' } = input
    const fields = resolveFields(input)
    const merged: Record<string, unknown> = {}
    const conflicts = new Set<string>()
    const decide = (field: string, decision: { value: unknown; conflict: boolean }): void => {
        merged[field] = decision.value
        if (decision.conflict) conflicts.add(field)
    }
    // 回滚开关的**同一函数**退化：`lww` = 整行赢家（不读 base、不做字段判定）
    if (mode === 'lww') {
        const winner = lwwWinner === 'remote' ? remote : local
        for (const field of fields) if (!isExcludedField(field)) merged[field] = winner[field]
        return { merged, conflicts: [] }
    }
    const handled = new Set<readonly string[]>()
    for (const field of fields) {
        if (isExcludedField(field)) continue
        if (SERVER_OWNED_FIELDS.has(field)) {
            merged[field] = remote[field]
            continue
        }
        const group = groupOf(field)
        if (group) {
            if (handled.has(group)) continue
            handled.add(group)
            const present = fields.filter((f) => group.includes(f) && !isExcludedField(f))
            const decision = mergeReminderGroup({
                base,
                remote,
                local,
                fields: present,
                winner: lwwWinner
            })
            for (const member of present) merged[member] = decision.values[member]
            if (decision.conflict) for (const member of present) conflicts.add(member)
            continue
        }
        if (field === 'tags') decide(field, mergeTagSet({ base, remote, local, winner: lwwWinner }))
        else if (field === 'archivedAt') {
            decide(field, resolveArchivedAt({ base, remote, local, winner: lwwWinner }))
        } else if (field === SORT_FIELD && local[field] === 0) merged[field] = remote[field]
        else {
            decide(field, resolveScalarField({ base, remote, local, field, winner: lwwWinner }))
        }
    }
    return { merged, conflicts: fields.filter((field) => conflicts.has(field)) }
}