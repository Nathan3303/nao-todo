// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
    initStoragePersistence,
    resetStoragePersistenceForTest,
    useStoragePersistence
} from '../hooks/use-storage-persistence'

/**
 * T886-07 AC5 桌面端 stub：不执行 Web persist，零调用
 */

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage')

afterEach(() => {
    resetStoragePersistenceForTest()
    if (originalStorageDescriptor) {
        Object.defineProperty(navigator, 'storage', originalStorageDescriptor)
    } else {
        Reflect.deleteProperty(navigator, 'storage')
    }
    vi.restoreAllMocks()
})

describe('T886-07 AC5 桌面端存储持久化 stub', () => {
    it('applies=false；init 不调用 navigator.storage.persist/persisted/estimate', async () => {
        const storage = {
            persist: vi.fn(async () => true),
            persisted: vi.fn(async () => true),
            estimate: vi.fn(async () => ({}))
        }
        Object.defineProperty(navigator, 'storage', { value: storage, configurable: true })
        const service = useStoragePersistence()
        expect(service.applies).toBe(false)
        await initStoragePersistence()
        await service.init()
        expect(storage.persist).not.toHaveBeenCalled()
        expect(storage.persisted).not.toHaveBeenCalled()
        expect(storage.estimate).not.toHaveBeenCalled()
    })
})