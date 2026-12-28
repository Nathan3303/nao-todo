/**
 * 桌面端存储持久化 stub（T886）
 *
 * @description 桌面端本地存储已持久化，不执行 Web 端浏览器持久化存储申请逻辑
 *              （零调用、零副作用）；设置页不渲染 Web 专属三态文案。
 *              与 Web 实现同名同形（经 `electron.vite.config.ts` 的 `@/hooks` 别名装配）。
 */
import { readonly, ref, type Ref } from 'vue'
import type {
    StoragePersistence,
    StoragePersistenceStatus
} from '@nao-todo/webapp/src/hooks/use-storage-persistence'

const status = ref<StoragePersistenceStatus>('unsupported')

export const useStoragePersistence = (): StoragePersistence => ({
    applies: false,
    status: readonly(status) as Readonly<Ref<StoragePersistenceStatus>>,
    init: async () => undefined
})

export const initStoragePersistence = (): Promise<void> => Promise.resolve()

export const resetStoragePersistenceForTest = (): void => {
    status.value = 'unsupported'
}