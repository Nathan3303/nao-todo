/**
 * 同步感知 A′ 运行接线（421 P1 · 实现已移入 `hooks/usecases/ports/sync-refresh.ts`）
 *
 * @description 本文件**只做 re-export**（web `data-plane.ts` / desktop `AppRoot.vue` 调用点零改动）。
 *              ⛔ 不得在此新增实现 —— 实现只有一处（`ports/sync-refresh.ts`）。
 */
export {
    startSyncRefreshRuntime,
    stopSyncRefreshRuntime,
    isSyncRefreshRuntimeRunning,
    type SyncRefreshRuntime,
    type SyncRefreshRuntimeOptions
} from '@/hooks/usecases/ports/sync-refresh'