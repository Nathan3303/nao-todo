// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { NueDiv, NueText } from 'nue-ui'
import { setLocale, t } from '@nao-todo/shared/locales'
import SettingsLocalDataNotice from '../index.vue'
import {
    initStoragePersistence,
    resetStoragePersistenceForTest,
    useStoragePersistence
} from '@/hooks/use-storage-persistence'

/**
 * T886-02/07/08 设置页存储持久化三态文案（真实组件挂载）
 */

const originalStorageDescriptor = Object.getOwnPropertyDescriptor(navigator, 'storage')

const makeStorage = (
    overrides: Partial<Record<'persist' | 'persisted' | 'estimate', unknown>> = {}
) =>
    ({
        persist: vi.fn(async () => true),
        persisted: vi
            .fn<() => Promise<boolean>>()
            .mockResolvedValueOnce(false)
            .mockResolvedValue(true),
        estimate: vi.fn(async () => ({})),
        ...overrides
    }) as {
        persist: ReturnType<typeof vi.fn>
        persisted: ReturnType<typeof vi.fn>
        estimate: ReturnType<typeof vi.fn>
    }

const mountNotice = (): VueWrapper => {
    return mount(SettingsLocalDataNotice, {
        global: { components: { 'nue-div': NueDiv, 'nue-text': NueText } }
    })
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
    resetStoragePersistenceForTest()
    Reflect.deleteProperty(navigator, 'storage')
    setLocale('zh-CN')
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    resetStoragePersistenceForTest()
    if (originalStorageDescriptor) {
        Object.defineProperty(navigator, 'storage', originalStorageDescriptor)
    } else {
        Reflect.deleteProperty(navigator, 'storage')
    }
    vi.restoreAllMocks()
})

describe('T886-02/AC1 设置页渲染已获持久存储态', () => {
    it('授予后显示 granted 文案 + data-status=granted；既有 5 条本地数据说明仍在', async () => {
        Object.defineProperty(navigator, 'storage', {
            value: makeStorage(),
            configurable: true
        })
        await initStoragePersistence()
        expect(useStoragePersistence().status.value).toBe('granted')

        wrapper = mountNotice()
        const status = wrapper.find('[data-storage-retention-status]')
        expect(status.exists()).toBe(true)
        expect(status.attributes('data-status')).toBe('granted')
        expect(status.text()).toBe(t('settings.localData.storageRetention.granted'))
        expect(status.text()).toContain('已获持久存储')
        for (const key of [
            'settings.localData.plaintext',
            'settings.localData.device',
            'settings.localData.boundary',
            'settings.localData.eviction',
            'settings.localData.endDifference'
        ] as const) {
            expect(wrapper.text()).toContain(t(key))
        }
    })
})

describe('T886-02/AC4 设置页渲染未获持久存储态', () => {
    it('未授予时显示 not-granted 文案并提示可能被清理', async () => {
        Object.defineProperty(navigator, 'storage', {
            value: makeStorage({
                persisted: vi.fn(async () => false),
                persist: vi.fn(async () => false)
            }),
            configurable: true
        })
        await initStoragePersistence()
        wrapper = mountNotice()
        const status = wrapper.find('[data-storage-retention-status]')
        expect(status.attributes('data-status')).toBe('not-granted')
        expect(status.text()).toBe(t('settings.localData.storageRetention.notGranted'))
        expect(status.text()).toContain('未获持久存储')
        expect(status.text()).toContain('可能被清除')
    })
})

describe('T886-04/AC3 设置页渲染不支持态', () => {
    it('浏览器无 storage API ⇒ 显示 unsupported 文案，不崩', async () => {
        await initStoragePersistence()
        wrapper = mountNotice()
        const status = wrapper.find('[data-storage-retention-status]')
        expect(status.attributes('data-status')).toBe('unsupported')
        expect(status.text()).toBe(t('settings.localData.storageRetention.unsupported'))
        expect(status.text()).toContain('不支持')
    })
})

describe('T886-09 AC6 挂起不阻塞：设置页仍正常挂载', () => {
    it('persisted 永不 resolve ⇒ 状态 checking，页面照常渲染不挂起', () => {
        const never = new Promise<never>(() => {})
        Object.defineProperty(navigator, 'storage', {
            value: makeStorage({ persisted: vi.fn(() => never) }),
            configurable: true
        })
        void initStoragePersistence()
        wrapper = mountNotice()
        expect(wrapper.find('[data-storage-retention-status]').attributes('data-status')).toBe(
            'checking'
        )
        expect(wrapper.text()).toContain(t('settings.localData.storageRetention.checking'))
        expect(wrapper.text()).toContain(t('settings.localData.plaintext'))
    })
})

describe('T886-10/11 AC7/AC8 文案合规与既有布局不变', () => {
    it('不出现禁用词/内部词；未新增按钮/输入/下拉控件', async () => {
        Object.defineProperty(navigator, 'storage', {
            value: makeStorage(),
            configurable: true
        })
        await initStoragePersistence()
        wrapper = mountNotice()
        const text = wrapper.text()
        for (const banned of [
            '永久保存',
            '永不丢失',
            '保证不丢',
            '绝对安全',
            '受保护',
            '加密',
            'IndexedDB',
            'persisted',
            'navigator.storage',
            'estimate'
        ]) {
            expect(text).not.toContain(banned)
        }
        expect(wrapper.text()).not.toMatch(/\bpersist\b/i)
        expect(wrapper.findAll('button')).toHaveLength(0)
        expect(wrapper.findAll('input')).toHaveLength(0)
        expect(wrapper.findAll('select')).toHaveLength(0)
        // 既有 5 条 + 持久存储状态 1 条，列表结构不变
        expect(wrapper.findAll('ul > li')).toHaveLength(6)
    })

    it('英文态：Durable storage 文案可读且不含禁用/内部词', async () => {
        Object.defineProperty(navigator, 'storage', {
            value: makeStorage(),
            configurable: true
        })
        await initStoragePersistence()
        setLocale('en-US')
        wrapper = mountNotice()
        const statusText = wrapper.find('[data-storage-retention-status]').text()
        expect(statusText).toContain('Durable storage granted')
        expect(statusText).not.toMatch(
            /permanent|never lose|guaranteed|absolute|encrypt|protect|IndexedDB|persisted|persist|navigator\.storage|estimate/i
        )
    })
})