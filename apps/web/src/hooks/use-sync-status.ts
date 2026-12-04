/**
 * 同步状态 hook（Phase 3 可观测）
 * @description 订阅 SyncStatus，返回响应式同步状态；组件卸载时自动取消订阅。
 *              webapp 单一真源：desktop 经 `@/hooks` 装配缝 re-export 复用（T115b 迁入）。
 */
import { onMounted, onUnmounted, ref } from 'vue'
import { syncPort, type SyncStatusState } from '@/hooks/usecases/ports/sync'

export type { SyncStatusState }

export const useSyncStatus = () => {
    // 组件挂载时取值（避免模块级快照副作用，见审查报告建议 N4）
    const status = ref<SyncStatusState>(syncPort.status())

    let unsubscribe: (() => void) | null = null

    onMounted(() => {
        status.value = syncPort.status()
        unsubscribe = syncPort.subscribe(() => {
            status.value = syncPort.status()
        })
    })

    onUnmounted(() => {
        unsubscribe?.()
        unsubscribe = null
    })

    return { status }
}