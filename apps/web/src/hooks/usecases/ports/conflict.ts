/**
 * 冲突数据面端口（421 P1 · 层边界收口）
 *
 * @description 转发 `conflict-journal` / `conflict-entity-registry` 既有导出，**不做加工**：
 *              差异由 infra 的 `diffFields` 算，本端口只换入口（判等口径留 P3a）。
 *              `userId` 由实现内部取（与原 hook 的 `currentUserId()` 判空同口径：
 *              `listConflicts` / `compareConflict` / 两个恢复动作内部对空 ID 已有早退语义）。
 *              类型从这里出口，组件与 `@/hooks` 只消费本模块的类型，⛔ 不再引 infra 深路径。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.5
 */
import { findConflictEntity } from '@nao-todo/infrastructure/src/persistence-sync/conflict-entity-registry'
import {
    CONFLICT_JOURNAL_LIMIT,
    canRetryLocalConflict,
    compareConflict,
    conflictObjectCount,
    listConflicts,
    resolveConflictKeepServer,
    resolveConflictRetryLocal,
    type ConflictComparison,
    type ConflictFieldDiff,
    type ConflictListItem,
    type ConflictListResult,
    type ConflictResolutionResult
} from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'
import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session'

export type {
    ConflictComparison,
    ConflictFieldDiff,
    ConflictListItem,
    ConflictListResult,
    ConflictResolutionResult
}

/** 冲突类型（= journal 条目 `kind`，单一真源） */
export type ConflictKind = ConflictListItem['kind']

export interface ConflictPort {
    /** 冲突记账列表（含折叠信号） */
    list(): Promise<ConflictListResult>
    /** 只读对比（败方快照 vs 当前行；无条目 ⇒ null） */
    compare(item: ConflictListItem): Promise<ConflictComparison | null>
    /** 动作 A「保留服务端版本」 */
    keepServer(item: ConflictListItem): Promise<ConflictResolutionResult>
    /** 动作 B「以我的版本重试」 */
    retryLocal(item: ConflictListItem): Promise<ConflictResolutionResult>
    /** 该类型是否提供「保留我的修改」（UI 与数据层同一判据） */
    canRetry(kind: ConflictKind): boolean
    /** 冲突对象数（distinct `table:entityId`，T346 统一计数口径） */
    objectCount(items: ReadonlyArray<ConflictListItem>): number
    /** 冲突当前行（供标题解析；= `getRecord` → `recordToEntity` 同一转换链） */
    currentEntity(table: string, entityId: string): Promise<Record<string, unknown> | null>
    /** 冲突记账上限（面向用户的折叠阈值同源） */
    readonly limit: number
}

/** 冲突端口实现（web；desktop 经同名文件一行 re-export） */
export const conflictPort: ConflictPort = {
    list: () => listConflicts(localSession.getCurrentUserId() ?? ''),
    compare: (item) =>
        compareConflict(localSession.getCurrentUserId() ?? '', item.table, item.entityId),
    keepServer: (item) =>
        resolveConflictKeepServer(localSession.getCurrentUserId() ?? '', item.table, item.entityId),
    retryLocal: (item) =>
        resolveConflictRetryLocal(localSession.getCurrentUserId() ?? '', item.table, item.entityId),
    canRetry: (kind) => canRetryLocalConflict(kind),
    objectCount: (items) => conflictObjectCount(items),
    currentEntity: async (table, entityId) => {
        const config = findConflictEntity(table)
        if (!config) return null
        const record = await config.getRecord(entityId)
        if (!record) return null
        return (await config.recordToEntity(record)) as Record<string, unknown>
    },
    limit: CONFLICT_JOURNAL_LIMIT
}