/**
 * 同步 / 镜像运行态端口（421 P1 · 层边界收口）
 *
 * @description `hooks/**` 与视图消费同步能力的**唯一入口**：逐方法转发 `persistence-sync` /
 *              `persistence-local` 既有导出，**不做加工**（不 map / 不 filter / 不补默认值 /
 *              不拼文案 / 不改错误语义），也**不包 `ref`** —— 响应式唯一来源仍是
 *              `subscribe`（`use-sync-status` 消费）。
 *              `mirrorCount` / `hasMirror` 为**组合查询**：内部取当前用户 + 数表行，仅拼接既有查询。
 *              端差异只允许出现在本文件（impl）与 `binding.ts`，⛔ 不得在 hook / facade 里加分支。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.1
 */
import type { ReminderTask } from '@nao-todo/shared/reminder'
import {
    BUSINESS_TABLES,
    localDatabase
} from '@nao-todo/infrastructure/src/persistence-local/db/local-database'
import { listReminderCandidates } from '@nao-todo/infrastructure/src/persistence-local/repos/task-reminder-candidates'
import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session'
import { initSnowflakeEpoch } from '@nao-todo/infrastructure/src/persistence-sync/epoch'
import { getServerTimeOffset } from '@nao-todo/infrastructure/src/persistence-sync/sync-config'
import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'
import {
    syncStatus,
    type SyncRunResult,
    type SyncStatusState
} from '@nao-todo/infrastructure/src/persistence-sync/sync-status'
import { syncTracker } from '@nao-todo/infrastructure/src/persistence-sync/sync-tracker'

/** 镜像计数的业务表名（与 `BUSINESS_TABLES` 同源，⛔ 不含 `auditLogs`） */
export type MirrorTableName = (typeof BUSINESS_TABLES)[number]

export type { SyncRunResult, SyncStatusState }

export interface SyncPort {
    /** 当前状态快照（`SyncStatus.get()`） */
    status(): SyncStatusState
    /** 订阅状态变更（返回取消订阅函数） */
    subscribe(listener: () => void): () => void
    /** 启动一次同步运行（门组件按**返回值**判成败，C-10/R4） */
    start(): Promise<SyncRunResult>
    /** 手动触发完整同步（返回值由调用方丢弃，既有语义） */
    requestManualSync(): Promise<void>
    /** 全量拉取（桌面重建本地数据用） */
    pullAll(): Promise<SyncRunResult>
    /** 冷启动恢复镜像新鲜度（`syncService.restoreMirrorStatus`） */
    restoreMirrorStatus(): Promise<void>
    /** 未回传写入条数（脏队列权威口径） */
    countDirty(userId: string): Promise<number>
    /** 组合查询：当前用户在该表的镜像行数（无会话 ⇒ 0） */
    mirrorCount(table: MirrorTableName): Promise<number>
    /** 组合查询：同步游标或任一业务表有行（= 原 `hasLocalMirror`） */
    hasMirror(userId: string): Promise<boolean>
    /** 本机提醒候选（`nowMs` 为校准后毫秒；无会话由 impl 既有硬失败口径抛出） */
    listReminderCandidates(nowMs: number): Promise<ReadonlyArray<ReminderTask>>
    /** 服务端时间偏移（ms） */
    serverTimeOffset(): number
    /** 刷新雪花 Epoch（失败回退缓存/默认，null = 不可用） */
    initSnowflakeEpoch(): Promise<number | null>
}

/** 同步 / 镜像端口实现（web；desktop 经同名文件一行 re-export） */
export const syncPort: SyncPort = {
    status: () => syncStatus.get(),
    subscribe: (listener) => syncStatus.subscribe(listener),
    start: () => syncService.start(),
    requestManualSync: async () => {
        await syncService.manualSync()
    },
    pullAll: () => syncService.pullAll(),
    restoreMirrorStatus: () => syncService.restoreMirrorStatus(),
    countDirty: (userId) => syncTracker.countDirty(userId),
    mirrorCount: async (table) => {
        const userId = localSession.getCurrentUserId()
        if (!userId) return 0
        return localDatabase.table(table).where('userId').equals(userId).count()
    },
    hasMirror: async (userId) => {
        if (!userId) return false
        if ((await localDatabase.syncCursor.where('userId').equals(userId).count()) > 0) {
            return true
        }
        for (const table of BUSINESS_TABLES) {
            if ((await localDatabase.table(table).where('userId').equals(userId).count()) > 0) {
                return true
            }
        }
        return false
    },
    listReminderCandidates: (nowMs) => listReminderCandidates(nowMs),
    serverTimeOffset: () => getServerTimeOffset(),
    initSnowflakeEpoch: () => initSnowflakeEpoch()
}