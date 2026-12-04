/**
 * 变更历史（审计日志）端口（421 P1 · 层边界收口）
 *
 * @description 转发 `audit-log` 既有两个导出，**不做加工**（`load` 的会话判空留在消费方 hook，
 *              与原 `use-task-history` 口径一致；`prune` 内部已吞错 ⇒ 只 `void`）。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.4
 */
import {
    loadAudit,
    pruneAuditLog,
    type AuditLogPage
} from '@nao-todo/infrastructure/src/persistence-sync/audit-log'

export type { AuditLogPage }

export interface HistoryPort {
    /** 按实体分页读（keyset 游标 `beforeSeq`；缺省页大小沿用 `loadAudit` 默认） */
    load(entityId: string, beforeSeq?: number, limit?: number): Promise<AuditLogPage>
    /** 裁切该用户超限日志（旁路，失败不得影响调用方） */
    prune(userId: string): void
}

/** 变更历史端口实现（web；desktop 经同名文件一行 re-export） */
export const historyPort: HistoryPort = {
    load: (entityId, beforeSeq, limit) => loadAudit(entityId, beforeSeq, limit),
    prune: (userId) => {
        void pruneAuditLog(userId)
    }
}