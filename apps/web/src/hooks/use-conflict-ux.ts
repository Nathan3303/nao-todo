/**
 * 冲突解决 UX（T165 / W3 · ADR §9.2）—— 组件与基础设施数据面的 DI 唯一入口
 *
 * @description 把 `conflict-journal` 的列表/只读对比/两种恢复动作包成响应式状态与动作，
 *              组件只消费本 hook（不在组件内直接编排仓储/数据面）。
 *              会话缺失（未登录）⇒ 不查库，退空面。
 * @see docs/adr/2026-09-24-stage2-both-ends-local-first.md §9.2
 */
import { computed, ref, type Ref } from 'vue'
import { useProjectsStore } from '@nao-todo/presentation/project'
import { useTagsStore } from '@nao-todo/presentation/tag'
import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session'
import { findConflictEntity } from '@nao-todo/infrastructure/src/persistence-sync/conflict-entity-registry'
import { collectConflictTitles, type ConflictTitleMap } from '@/components/sync/conflict-title'
import {
    compareConflict,
    listConflicts,
    resolveConflictKeepServer,
    resolveConflictRetryLocal
} from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'
import {
    conflictPort,
    type ConflictComparison,
    type ConflictKind,
    type ConflictListItem,
    type ConflictResolutionResult
} from '@/hooks/usecases/ports/conflict'

export type {
    ConflictComparison,
    ConflictFieldDiff,
    ConflictKind,
    ConflictListItem,
    ConflictListResult,
    ConflictResolutionResult
} from '@/hooks/usecases/ports/conflict'

export interface ConflictUx {
    items: Ref<ConflictListItem[]>
    folded: Ref<boolean>
    foldedReason: Ref<'limit' | 'evicted' | null>
    loading: Ref<boolean>
    error: Ref<string | null>
    comparison: Ref<ConflictComparison | null>
    /** DEF-134：左栏标题来源（`table:entityId` ⇒ 当前行可读名 + 父任务名；见 `conflict-title.ts`） */
    titles: Ref<ConflictTitleMap>
    /** 动作 B 显式失败（无映射/无快照）⇒ 供 UI 提示，不静默 */
    retryFailed: Ref<boolean>
    /** 动作 A 两态（A2）：旧服务端 ⇒ 「将在下次同步后生效」（不得假装成功） */
    keepServerPending: Ref<boolean>
    /** 动作 A 失败（新编辑 / 快照过期 / 解密失败 / 不支持）⇒ 可见失败，条目保留 */
    keepServerFailed: Ref<boolean>
    refresh: () => Promise<void>
    compare: (item: ConflictListItem) => Promise<void>
    keepServer: (item: ConflictListItem) => Promise<ConflictResolutionResult>
    retryLocal: (item: ConflictListItem) => Promise<void>
    /** DEF-133：`tags` 字段的标签 ID ⇒ 名称（解析不到 ⇒ undefined ⇒ UI 回退「未知标签」） */
    resolveTagName: (id: string) => string | undefined
    /** DEF-133：`projectId` ⇒ 清单名称（解析不到 ⇒ undefined ⇒ UI 回退「未知清单」） */
    resolveProjectName: (id: string) => string | undefined
    /** 冲突记账上限（折叠阈值同源；= `conflictPort.limit`，组件不再直连 infra 常量） */
    limit: number
    /** 该类型是否提供「保留我的修改」（与数据层 `canRetryLocalConflict` 同一判据） */
    canRetry: (kind: ConflictKind) => boolean
    /** 冲突对象数（distinct `table:entityId`，T346 统一计数口径） */
    objectCount: Ref<number>
}

export const useConflictUx = (): ConflictUx => {
    const tagsStore = useTagsStore()
    const projectsStore = useProjectsStore()
    const items = ref<ConflictListItem[]>([])
    const folded = ref(false)
    const foldedReason = ref<'limit' | 'evicted' | null>(null)
    const loading = ref(false)
    const error = ref<string | null>(null)
    const comparison = ref<ConflictComparison | null>(null)
    const titles = ref<ConflictTitleMap>({})
    const retryFailed = ref(false)
    const keepServerPending = ref(false)
    const keepServerFailed = ref(false)

    /** 冲突对象数（T346 口径由端口提供，组件侧只读 ref） */
    const objectCount = computed(() => conflictPort.objectCount(items.value))

    const currentUserId = (): string => localSession.getCurrentUserId() ?? ''

    /** 标题解析的并发令牌（刷新重入时丢弃旧结果，避免串台） */
    let titleRun = 0

    /**
     * 解析左栏标题（DEF-134）
     * @description 数据面只读（`getRecord` → `recordToEntity` 同一转换链）；失败即降级，不影响列表渲染。
     *              ⚠️ `T680 / M4` 起与 `compareConflict` 的 `current` **不再同源**（带 `serverCurrent` 的条目
     *              其 `current` 取服务端当前行）—— 标题固定取**本地行**（用于指认「我这边这条记录」）。
     *              异步补齐 ⇒ 不阻塞列表首帧（先出行，标题随后替换）。
     */
    const resolveTitles = async (list: ConflictListItem[], run: number): Promise<void> => {
        const resolved = await collectConflictTitles(list, {
            getCurrent: async (table, entityId) => {
                const config = findConflictEntity(table)
                if (!config) return null
                const record = await config.getRecord(entityId)
                return record ? await config.recordToEntity(record) : null
            }
        })
        if (run !== titleRun) return
        titles.value = resolved
    }

    const refresh = async (): Promise<void> => {
        const userId = currentUserId()
        if (!userId) {
            items.value = []
            titles.value = {}
            folded.value = false
            foldedReason.value = null
            return
        }
        loading.value = true
        error.value = null
        try {
            const result = await listConflicts(userId)
            items.value = result.items
            folded.value = result.folded
            foldedReason.value = result.foldedReason
            titleRun += 1
            void resolveTitles(result.items, titleRun)
        } catch (err) {
            error.value = err instanceof Error ? err.message : String(err)
        } finally {
            loading.value = false
        }
    }

    const compare = async (item: ConflictListItem): Promise<void> => {
        const userId = currentUserId()
        if (!userId) return
        retryFailed.value = false
        comparison.value = await compareConflict(userId, item.table, item.entityId)
    }

    const keepServer = async (item: ConflictListItem): Promise<ConflictResolutionResult> => {
        const userId = currentUserId()
        if (!userId) return { ok: false, remaining: 0 }
        retryFailed.value = false
        keepServerPending.value = false
        keepServerFailed.value = false
        const result = await resolveConflictKeepServer(userId, item.table, item.entityId)
        // A2 两态：待下次同步 / 失败（条目保留 ⇒ 不静默）
        keepServerPending.value = result.pendingNextSync === true
        keepServerFailed.value = !result.ok && !keepServerPending.value
        if (result.ok) {
            comparison.value = null
            await refresh()
        }
        return result
    }

    const retryLocal = async (item: ConflictListItem): Promise<void> => {
        const userId = currentUserId()
        if (!userId) return
        const result = await resolveConflictRetryLocal(userId, item.table, item.entityId)
        if (!result.ok) {
            retryFailed.value = true
            return
        }
        retryFailed.value = false
        comparison.value = null
        await refresh()
    }

    return {
        items,
        folded,
        foldedReason,
        loading,
        error,
        comparison,
        titles,
        retryFailed,
        keepServerPending,
        keepServerFailed,
        refresh,
        compare,
        keepServer,
        retryLocal,
        resolveTagName: (id) => tagsStore.getTag(id)?.name,
        resolveProjectName: (id) => projectsStore.getProject(id)?.name,
        limit: conflictPort.limit,
        canRetry: (kind) => conflictPort.canRetry(kind),
        objectCount
    }
}