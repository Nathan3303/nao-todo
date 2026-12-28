import { describe, expect, it } from 'vite-plus/test'
import { messages } from '@nao-todo/shared/locales/messages'

/**
 * T886-10/11/12 静态契约：禁用词、内部词、启动接线、桌面隔离、无新增控件/token
 */

const rawModules = import.meta.glob(
    [
        '/apps/web/src/main.ts',
        '/apps/desktop/src/renderer/src/main.ts',
        '/apps/web/src/hooks/use-storage-persistence.ts',
        '/apps/desktop/src/renderer/src/hooks/use-storage-persistence.ts',
        '/apps/web/src/components/settings/local-data-notice/index.vue',
        '/apps/web/src/components/settings/local-data-notice/__tests__/local-data-notice.test.ts'
    ],
    { query: '?raw', import: 'default', eager: true }
) as Record<string, string>

const rawOf = (path: string): string => rawModules[path] ?? ''

describe('T886-10 AC7 文案合规（禁用词 / 内部词 / 中英齐备）', () => {
    const keys = [
        'settings.localData.storageRetention.checking',
        'settings.localData.storageRetention.granted',
        'settings.localData.storageRetention.notGranted',
        'settings.localData.storageRetention.unsupported'
    ] as const

    it('zh-CN / en-US 四态键非空且语义对应已授予/未授予/不支持/检查中', () => {
        const zh = messages['zh-CN'] as unknown as Record<string, string>
        const en = messages['en-US'] as unknown as Record<string, string>
        for (const key of keys) {
            expect(zh[key]?.trim(), `zh ${key}`).toBeTruthy()
            expect(en[key]?.trim(), `en ${key}`).toBeTruthy()
        }
        expect(zh['settings.localData.storageRetention.granted']).toContain('已获持久存储')
        expect(zh['settings.localData.storageRetention.notGranted']).toContain('未获持久存储')
        expect(zh['settings.localData.storageRetention.unsupported']).toContain('不支持')
        expect(en['settings.localData.storageRetention.granted']).toContain('granted')
        expect(en['settings.localData.storageRetention.notGranted']).toContain('not granted')
        expect(en['settings.localData.storageRetention.unsupported']).toContain('Not supported')
    })

    it('新增文案值不含夸大保证词与内部术语（中英）', () => {
        const zh = messages['zh-CN'] as unknown as Record<string, string>
        const en = messages['en-US'] as unknown as Record<string, string>
        const zhBanned = [/永久保存/, /永不丢失/, /保证不丢/, /绝对安全/, /受保护/, /加密/]
        const enBanned = [
            /IndexedDB/i,
            /persisted/i,
            /navigator\.storage/i,
            /persist/i,
            /estimate/i,
            /permanent/i,
            /never lose/i,
            /guaranteed/i,
            /absolute/i,
            /encrypt/i,
            /protect/i
        ]
        for (const key of keys) {
            for (const pattern of zhBanned) {
                expect(zh[key], `${key} vs ${pattern}`).not.toMatch(pattern)
            }
            for (const pattern of enBanned) {
                expect(en[key], `${key} vs ${pattern}`).not.toMatch(pattern)
            }
        }
    })
})

describe('T886-01/AC5 启动接线与桌面隔离静态契约', () => {
    it('Web main.ts 调用 initStoragePersistence 且不 await 阻塞首屏', () => {
        const main = rawOf('/apps/web/src/main.ts')
        expect(main).toContain(
            "import { initStoragePersistence } from './hooks/use-storage-persistence'"
        )
        expect(main).toMatch(/app\.mount\('#app'\)[\s\S]*void initStoragePersistence\(\)/)
        expect(main).not.toMatch(/await\s+initStoragePersistence/)
    })

    it('桌面端 main.ts 不引用 Web persist 初始化；桌面 hook 为无副作用 stub', () => {
        const desktopMain = rawOf('/apps/desktop/src/renderer/src/main.ts')
        expect(desktopMain).not.toContain('initStoragePersistence')
        expect(desktopMain).not.toContain('navigator.storage')
        const desktopHook = rawOf('/apps/desktop/src/renderer/src/hooks/use-storage-persistence.ts')
        expect(desktopHook).toContain('applies: false')
        expect(desktopHook).toContain('init: async () => undefined')
        expect(desktopHook).not.toContain('navigator.storage')
        expect(desktopHook).not.toContain('storage.persist')
    })

    it('Web 服务对三类 API 缺失/抛错都有降级捕获', () => {
        const service = rawOf('/apps/web/src/hooks/use-storage-persistence.ts')
        expect(service).toContain('typeof storage.persist !==')
        expect(service).toContain('typeof storage.persisted !==')
        expect(service).toContain('typeof storage.estimate !==')
        expect(service).toContain("status.value = 'unsupported'")
        expect(service).toContain('initPromise')
    })
})

describe('T886-11/12 AC8/AC9 无新增控件 / 布局 / token；AC17 既有断言未削弱', () => {
    it('notice 仅新增文本 li，无按钮/输入/下拉/新 token；既有 AC17 测试仍断言不出现加密/受保护', () => {
        const notice = rawOf('/apps/web/src/components/settings/local-data-notice/index.vue')
        expect(notice).toContain('data-storage-retention-status')
        expect(notice).not.toContain('<nue-button')
        expect(notice).not.toContain('<nue-input')
        expect(notice).not.toContain('<button')
        expect(notice).not.toContain('<input')
        expect(notice).not.toContain('<select')
        expect(notice).not.toMatch(/--nue-[a-z0-9-]+\s*:/)
        const existingTest = rawOf(
            '/apps/web/src/components/settings/local-data-notice/__tests__/local-data-notice.test.ts'
        )
        expect(existingTest).toContain("expect(text).not.toContain('受保护')")
        expect(existingTest).toContain("expect(text).not.toContain('加密')")
        expect(existingTest).toContain("expect(text).toContain('浏览器可能清除')")
    })
})