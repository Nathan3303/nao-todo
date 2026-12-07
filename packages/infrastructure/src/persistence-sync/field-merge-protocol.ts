/**
 * 字段级三方合并的**协议侧配置**（T677 · P3a `T855`）
 *
 * @description 判定（B1–B5）已上移 `@nao-todo/domain-task/src/domain/policies`；
 *              本文件只保留 infra 协议事实与合并域装配。`field-merge.ts` re-export 公共名，
 *              既有 import 路径不变。
 */

import { REMINDER_GROUP_FIELDS, type MergeWinner } from '@nao-todo/domain-task/src/domain/policies'
import { SYNC_COMPARE_IGNORED_FIELDS } from './sync-normalize'

export type { MergeWinner }

/** 合并模式：`merge` = 字段级三方；`lww` = 整行赢家退化（同一函数，⛔ 不是第二套算法） */
export type MergeMode = 'merge' | 'lww'

/** 回滚开关的存储键（ADR D7 固定；`merge` 默认 / `lww` 一键降级） */
export const FIELD_MERGE_MODE_KEY = 'nao-todo:field-merge-mode'

/** 解析当前合并模式（唯一读取点；`lww` 之外的任何情形 ⇒ `merge`） */
export const resolveMergeMode = (): MergeMode => {
    try {
        if (typeof localStorage === 'undefined') return 'merge'
        return localStorage.getItem(FIELD_MERGE_MODE_KEY) === 'lww' ? 'lww' : 'merge'
    } catch {
        return 'merge'
    }
}

/** 字段组（唯一来源 = domain `REMINDER_GROUP_FIELDS`；组内原子裁决） */
export const FIELD_GROUPS: readonly (readonly string[])[] = [REMINDER_GROUP_FIELDS]

/** 服务端 owned 的派生计数：本地不可写 ⇒ 恒取 `R`（不进冲突判定） */
export const SERVER_OWNED_FIELDS: ReadonlySet<string> = new Set([
    'checkItemCount',
    'commentCount',
    'subtaskCount'
])

/** 墓碑字段：整行裁决（R-4），**不进合并域** */
const TOMBSTONE_FIELD = 'deletedAt'

/** 队列内部字段：只在本地队列内流转，⛔ 不得出现在合并结果 / 推送载荷 */
const QUEUE_ONLY_FIELDS: ReadonlySet<string> = new Set(['fieldBase'])

/** 排序值字段：本地 `0` = 未设置 ⇒ 取 `R`（协议特例） */
export const SORT_FIELD = 'sortId'

export interface FieldMergeInput {
    /** 字段级基准 `B`（`fieldBase`）；缺省 ⇒ 全部字段按「无基准 ⇒ 保守」处理 */
    base?: Record<string, unknown>
    /** 云端当前 `R` */
    remote: Record<string, unknown>
    /** 本地当前 `L` */
    local: Record<string, unknown>
    /** 合并域（= `entityToPush` 键集 − 忽略集）；缺省 ⇒ `local ∪ remote ∪ base` */
    fields?: readonly string[]
    /** 默认 `merge` */
    mode?: MergeMode
    /** 冲突字段 / `lww` 整行取值方向；默认 `local` */
    lwwWinner?: MergeWinner
}

export interface FieldMergeResult {
    /** 合并结果（**只含合并域字段**；不含 `fieldBase` / 任何同步元数据） */
    merged: Record<string, unknown>
    /** 冲突字段（按 `fields` 顺序，确定性；空数组 = 全部自动合并成功） */
    conflicts: string[]
}

/** 合并域剔除：同步元数据 + 队列内部字段 + 墓碑 */
export const isExcludedField = (field: string): boolean =>
    SYNC_COMPARE_IGNORED_FIELDS.has(field) ||
    QUEUE_ONLY_FIELDS.has(field) ||
    field === TOMBSTONE_FIELD

/** 合并域判定（**单一来源**；⛔ 调用方不得另写一份剔除规则） */
export const isMergeDomainField = (field: string): boolean => !isExcludedField(field)

export const resolveFields = (input: FieldMergeInput): string[] => {
    if (input.fields) return [...new Set(input.fields)]
    const union = new Set<string>()
    for (const record of [input.local, input.remote, input.base]) {
        if (record) for (const field of Object.keys(record)) union.add(field)
    }
    return [...union]
}

export const groupOf = (field: string): readonly string[] | undefined =>
    FIELD_GROUPS.find((group) => group.includes(field))