/**
 * Web 端存储持久化（T886 · `navigator.storage.persist`）
 *
 * @description 三态模型：`checking`（异步检查中）/ `granted`（已获持久存储）/
 *              `not-granted`（未获持久存储）/ `unsupported`（不支持/降级）。
 *              申请幂等：同一会话内 `init()` 只发起一次探测与申请；已 `persisted()===true`
 *              时不再调用 `persist()`；拒绝/异常后本会话不重复请求。
 *              全流程异步、永不 reject、不阻塞首屏；任何 API 缺失/抛错/返回非 true
 *              都降级为可读状态，不向上抛出。
 *              桌面端经 `electron.vite.config.ts` 的 `@/hooks` 别名命中同名 stub
 *              （`apps/desktop/src/renderer/src/hooks/use-storage-persistence.ts`），
 *              不执行本文件逻辑、不渲染 Web 专属文案。
 */
import { readonly, ref, type Ref } from 'vue'

export type StoragePersistenceStatus = 'checking' | 'granted' | 'not-granted' | 'unsupported'

export type StorageManagerLike = {
    persist?: () => Promise<boolean>
    persisted?: () => Promise<boolean>
    estimate?: () => Promise<unknown>
}

export type StoragePersistence = {
    /** 当前平台是否适用（Web = true；桌面 stub = false ⇒ 设置页不渲染 Web 专属文案） */
    applies: boolean
    /** 当前持久化存储状态（只读响应式） */
    status: Readonly<Ref<StoragePersistenceStatus>>
    /** 幂等初始化（异步申请/读取状态；不 reject、不阻塞调用方） */
    init: () => Promise<void>
}

export type StoragePersistenceOptions = {
    /** 平台判定（默认 true = Web；测试/桌面可注入 false） */
    isWeb?: () => boolean
    /** 浏览器存储 API 读取（默认 `navigator.storage`；可注入用于单测） */
    getStorage?: () => StorageManagerLike | undefined
}

const defaultGetStorage = (): StorageManagerLike | undefined => {
    try {
        if (typeof navigator === 'undefined') return undefined
        return (navigator as Navigator & { storage?: StorageManagerLike }).storage
    } catch {
        return undefined
    }
}

/**
 * 创建存储持久化服务（纯逻辑 + 浏览器 API 端口可注入）
 */
export const createStoragePersistenceService = (
    options: StoragePersistenceOptions = {}
): StoragePersistence & { resetForTest: () => void } => {
    const isWeb = options.isWeb ?? (() => true)
    const getStorage = options.getStorage ?? defaultGetStorage
    const status = ref<StoragePersistenceStatus>('checking')
    let initPromise: Promise<void> | null = null

    const resolveStatus = async (storage: StorageManagerLike): Promise<void> => {
        try {
            // estimate 作为存储 API 可用性探测（缺失/抛错按降级处理，结果不用于文案）
            await storage.estimate!()
            const already = await storage.persisted!()
            if (already === true) {
                status.value = 'granted'
                return
            }
            const granted = await storage.persist!()
            if (granted !== true) {
                status.value = 'not-granted'
                return
            }
            const confirmed = await storage.persisted!()
            status.value = confirmed === true ? 'granted' : 'not-granted'
        } catch {
            status.value = 'unsupported'
        }
    }

    const init = (): Promise<void> => {
        if (initPromise) return initPromise
        if (!isWeb()) {
            status.value = 'unsupported'
            initPromise = Promise.resolve()
            return initPromise
        }
        let storage: StorageManagerLike | undefined
        try {
            storage = getStorage()
        } catch {
            storage = undefined
        }
        if (
            !storage ||
            typeof storage.persist !== 'function' ||
            typeof storage.persisted !== 'function' ||
            typeof storage.estimate !== 'function'
        ) {
            status.value = 'unsupported'
            initPromise = Promise.resolve()
            return initPromise
        }
        const target = storage
        initPromise = resolveStatus(target)
        return initPromise
    }

    return {
        applies: isWeb(),
        status: readonly(status) as Readonly<Ref<StoragePersistenceStatus>>,
        init,
        resetForTest: () => {
            status.value = 'checking'
            initPromise = null
        }
    }
}

const defaultService = createStoragePersistenceService()

/** 获取 Web 存储持久化服务单例 */
export const useStoragePersistence = (): StoragePersistence => defaultService

/** 应用启动装配入口（幂等、异步、不阻塞） */
export const initStoragePersistence = (): Promise<void> => defaultService.init()

/** 重置单例（仅测试） */
export const resetStoragePersistenceForTest = (): void => defaultService.resetForTest()