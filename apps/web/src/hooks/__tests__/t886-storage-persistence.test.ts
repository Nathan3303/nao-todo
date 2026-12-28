// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
    createStoragePersistenceService,
    initStoragePersistence,
    resetStoragePersistenceForTest,
    useStoragePersistence,
    type StorageManagerLike
} from '../use-storage-persistence'

/**
 * T886 目标用例 · 存储持久化服务（AC1–AC6）
 * 覆盖：支持且授予 / 已持久化跳过 / 不支持 / 未授予不重试 / 各类抛错与缺失降级 /
 *       挂起不阻塞 / 桌面平台零调用。
 */

const makeStorage = (overrides: Partial<Record<keyof StorageManagerLike, unknown>> = {}) => {
    const persisted = vi
        .fn<() => Promise<boolean>>()
        .mockResolvedValueOnce(false)
        .mockResolvedValue(true)
    const storage = {
        persist: vi.fn<() => Promise<boolean>>(async () => true),
        persisted,
        estimate: vi.fn<() => Promise<unknown>>(async () => ({})),
        ...overrides
    }
    return storage as {
        persist: ReturnType<typeof vi.fn>
        persisted: ReturnType<typeof vi.fn>
        estimate: ReturnType<typeof vi.fn>
    } & StorageManagerLike
}

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage')

beforeEach(() => {
    resetStoragePersistenceForTest()
})

afterEach(() => {
    resetStoragePersistenceForTest()
    if (originalStorageDescriptor) {
        Object.defineProperty(navigator, 'storage', originalStorageDescriptor)
    } else {
        Reflect.deleteProperty(navigator, 'storage')
    }
    vi.restoreAllMocks()
})

describe('T886-01/02 AC1 支持且授予：persist 恰好 1 次，状态已获持久存储', () => {
    it('persisted 首读 false → persist true → 再读 true ⇒ granted，调用次数正确；重复 init 不再请求', async () => {
        const storage = makeStorage()
        const service = createStoragePersistenceService({ getStorage: () => storage })

        await service.init()
        expect(service.status.value).toBe('granted')
        expect(storage.persist).toHaveBeenCalledTimes(1)
        expect(storage.persisted).toHaveBeenCalledTimes(2)
        expect(storage.estimate).toHaveBeenCalledTimes(1)

        await service.init()
        await service.init()
        expect(storage.persist).toHaveBeenCalledTimes(1)
        expect(storage.persisted).toHaveBeenCalledTimes(2)
    })
})

describe('T886-03 AC2 已持久化环境：persist 0 次，直接 granted', () => {
    it('persisted 首读 true ⇒ 不调用 persist；多次 init 仍为 0 次', async () => {
        const storage = makeStorage({
            persisted: vi.fn(async () => true)
        })
        const service = createStoragePersistenceService({ getStorage: () => storage })

        await service.init()
        expect(service.status.value).toBe('granted')
        expect(storage.persist).not.toHaveBeenCalled()

        await service.init()
        expect(storage.persist).not.toHaveBeenCalled()
    })
})

describe('T886-04 AC3 不支持：storage / persist 缺失两态降级不抛错', () => {
    it('navigator.storage 缺失 ⇒ unsupported', async () => {
        const service = createStoragePersistenceService({ getStorage: () => undefined })
        await expect(service.init()).resolves.toBeUndefined()
        expect(service.status.value).toBe('unsupported')
    })

    it('storage 存在但缺 persist / persisted / estimate ⇒ unsupported，不调用 persist', async () => {
        const cases: StorageManagerLike[] = [
            {},
            { persisted: vi.fn(async () => true), estimate: vi.fn(async () => ({})) },
            { persist: vi.fn(async () => true), estimate: vi.fn(async () => ({})) },
            { persist: vi.fn(async () => true), persisted: vi.fn(async () => true) }
        ]
        for (const storage of cases) {
            const service = createStoragePersistenceService({ getStorage: () => storage })
            await expect(service.init()).resolves.toBeUndefined()
            expect(service.status.value).toBe('unsupported')
        }
    })
})

describe('T886-05 AC4 未授予：状态 not-granted，本会话不重复请求', () => {
    it('persist false ⇒ not-granted；重复 init 只调用 persist 1 次，无未处理拒绝', async () => {
        const unhandled = vi.fn()
        window.addEventListener('unhandledrejection', unhandled)
        const storage = makeStorage({
            persisted: vi.fn(async () => false),
            persist: vi.fn(async () => false)
        })
        const service = createStoragePersistenceService({ getStorage: () => storage })

        await service.init()
        expect(service.status.value).toBe('not-granted')
        await service.init()
        await service.init()
        expect(storage.persist).toHaveBeenCalledTimes(1)
        expect(unhandled).not.toHaveBeenCalled()
        window.removeEventListener('unhandledrejection', unhandled)
    })
})

describe('T886-06/08 AC6 抛错/缺失降级：不崩、不阻塞、不重试', () => {
    it('persist 同步 throw / Promise reject ⇒ unsupported；重复 init 不追加请求', async () => {
        const syncThrow = makeStorage({
            persisted: vi.fn(async () => false),
            persist: vi.fn(() => {
                throw new Error('denied')
            })
        })
        const syncService = createStoragePersistenceService({ getStorage: () => syncThrow })
        await expect(syncService.init()).resolves.toBeUndefined()
        expect(syncService.status.value).toBe('unsupported')
        await syncService.init()
        expect(syncThrow.persist).toHaveBeenCalledTimes(1)

        const reject = makeStorage({
            persisted: vi.fn(async () => false),
            persist: vi.fn(async () => {
                throw new Error('network-like failure')
            })
        })
        const rejectService = createStoragePersistenceService({ getStorage: () => reject })
        await expect(rejectService.init()).resolves.toBeUndefined()
        expect(rejectService.status.value).toBe('unsupported')
        await rejectService.init()
        expect(reject.persist).toHaveBeenCalledTimes(1)
    })

    it('persisted / estimate 缺失或抛错 ⇒ unsupported，不崩', async () => {
        const persistedThrow = makeStorage({
            persisted: vi.fn(async () => {
                throw new Error('persisted failed')
            })
        })
        const s1 = createStoragePersistenceService({ getStorage: () => persistedThrow })
        await s1.init()
        expect(s1.status.value).toBe('unsupported')
        expect(persistedThrow.persist).not.toHaveBeenCalled()

        const estimateThrow = makeStorage({
            estimate: vi.fn(async () => {
                throw new Error('estimate failed')
            })
        })
        const s2 = createStoragePersistenceService({ getStorage: () => estimateThrow })
        await s2.init()
        expect(s2.status.value).toBe('unsupported')

        const estimateMissing = makeStorage({ estimate: undefined })
        const s3 = createStoragePersistenceService({ getStorage: () => estimateMissing })
        await s3.init()
        expect(s3.status.value).toBe('unsupported')
    })

    it('挂起（永不 resolve）：init 不阻塞、状态保持 checking、后续调用复用同一 Promise', () => {
        const never = new Promise<never>(() => {})
        const storage = makeStorage({
            persisted: vi.fn(() => never)
        })
        const service = createStoragePersistenceService({ getStorage: () => storage })
        const first = service.init()
        const second = service.init()
        expect(first).toBe(second)
        expect(service.status.value).toBe('checking')
        expect(storage.persist).not.toHaveBeenCalled()
    })
})

describe('T886-07 AC5 桌面端平台：零 Web persist 调用', () => {
    it('isWeb=false ⇒ 不调用 persist/persisted/estimate，applies=false', async () => {
        const storage = makeStorage()
        const service = createStoragePersistenceService({
            isWeb: () => false,
            getStorage: () => storage
        })
        await service.init()
        expect(service.applies).toBe(false)
        expect(storage.persist).not.toHaveBeenCalled()
        expect(storage.persisted).not.toHaveBeenCalled()
        expect(storage.estimate).not.toHaveBeenCalled()
    })
})

describe('T886 singleton 默认 navigator.storage 接线', () => {
    it('initStoragePersistence 使用 navigator.storage.persist 并更新 useStoragePersistence().status', async () => {
        const storage = makeStorage()
        Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
        await initStoragePersistence()
        expect(useStoragePersistence().status.value).toBe('granted')
        expect(storage.persist).toHaveBeenCalledTimes(1)
    })
})