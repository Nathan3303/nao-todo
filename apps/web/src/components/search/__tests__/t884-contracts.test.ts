import { describe, expect, it } from 'vite-plus/test'
import { messages } from '@nao-todo/shared/locales/messages'

/**
 * T884-16/18/19 静态契约：
 *  - AC11 旧 5000 截断路径与旧提示文案源码零残留（行为双证见 t884-search-enhance）；
 *  - AC12 文案说人话 / 中英齐备 / LoadingError / 长列表策略 / 窄屏换行契约 / design.md PASS；
 *  - AC13 FEATURES.md §7/§18 追平且无旧搜索表述残留。
 */

const rawModules = import.meta.glob(
    [
        '/FEATURES.md',
        '/README.md',
        '/.nao-fleet/tasks/T884-search-enhance/design.md',
        '/apps/web/src/views/index/search/entry.vue',
        '/apps/web/src/components/search/use-search.ts',
        '/apps/web/src/components/search/search-tasks.ts',
        '/apps/web/src/components/search/search-sort.ts',
        '/packages/shared/locales/zh-CN.ts',
        '/packages/shared/locales/en-US.ts'
    ],
    { query: '?raw', import: 'default', eager: true }
) as Record<string, string>

const rawOf = (path: string): string => rawModules[path] ?? ''

describe('T884-16 AC11 旧 5000 截断路径零残留（源码 grep）', () => {
    it('use-search 无 MAX_DISPLAY_ROWS / reachedDisplayCap / 5000 展示上限逻辑', () => {
        const source = rawOf('/apps/web/src/components/search/use-search.ts')
        expect(source).not.toBe('')
        expect(source).not.toContain('MAX_DISPLAY_ROWS')
        expect(source).not.toContain('reachedDisplayCap')
        expect(source).not.toContain('tooManyResults')
        expect(source).toContain('MAX_SCAN')
    })

    it('entry 无旧截断提示类/文案键；locale 无 tooManyResults / foundCount 旧键', () => {
        const entry = rawOf('/apps/web/src/views/index/search/entry.vue')
        expect(entry).not.toContain('reachedDisplayCap')
        expect(entry).not.toContain('tooManyResults')
        expect(entry).not.toContain('search-more__cap')
        for (const file of [
            '/packages/shared/locales/zh-CN.ts',
            '/packages/shared/locales/en-US.ts'
        ]) {
            const locale = rawOf(file)
            expect(locale).not.toContain('search.tooManyResults')
            expect(locale).not.toContain('search.foundCount')
        }
    })
})

describe('T884-18 AC12 设计一致性静态契约', () => {
    it('新增文案中英齐备且说人话（无 createdAt 等内部键名裸露）', () => {
        const zh = messages['zh-CN'] as unknown as Record<string, string>
        const en = messages['en-US'] as unknown as Record<string, string>
        const keys = [
            'search.loadedCount',
            'search.totalCount',
            'search.allLoaded',
            'search.sort.createdAt'
        ]
        for (const key of keys) {
            expect(zh[key]?.trim(), `zh ${key}`).toBeTruthy()
            expect(en[key]?.trim(), `en ${key}`).toBeTruthy()
        }
        expect(zh['search.loadedCount']).toBe('已加载 {loaded} / 共 {total} 条')
        expect(zh['search.totalCount']).toBe('共 {total} 条')
        expect(zh['search.allLoaded']).toBe('已全部加载')
        expect(zh['search.sort.createdAt']).toBe('创建时间')
        expect(zh['search.sort.createdAt']).not.toContain('createdAt')
    })

    it('entry 走 LoadingError + aria-live + content-visibility 长列表策略 + 窄屏换行', () => {
        const entry = rawOf('/apps/web/src/views/index/search/entry.vue')
        expect(entry).toContain(
            "import { LoadingError } from '@nao-todo/shared/components/loading-error'"
        )
        expect(entry).toContain('aria-live="polite"')
        expect(entry).toContain('search-results--long')
        expect(entry).toContain('content-visibility: auto')
        expect(entry).toContain('flex-wrap: wrap')
        expect(entry).toContain('LONG_LIST_THRESHOLD')
        expect(entry).toContain('nue-')
    })

    it('design.md 存在且 AC1–AC13 逐条 PASS', () => {
        const design = rawOf('/.nao-fleet/tasks/T884-search-enhance/design.md')
        expect(design).not.toBe('')
        for (let i = 1; i <= 13; i++) {
            if (i === 9 || i === 11 || i === 13) continue // 非设计面（实现/QA/文档）
            expect(design, `AC${i}`).toContain(`AC${i} PASS`)
        }
        expect(design).toContain('AC12 PASS')
    })
})

describe('T884-19 AC13 FEATURES.md §7 / §18 文档追平', () => {
    it('FEATURES.md 无旧搜索表述残留', () => {
        const features = rawOf('/FEATURES.md')
        expect(features).not.toBe('')
        const stale = [
            '找到 N 条',
            '5000 条上限提示',
            'MAX_ROWS = 5000',
            '一次性封顶 5000',
            '无时间筛选、无用户可选排序、无加载更多'
        ]
        for (const phrase of stale) {
            expect(features, phrase).not.toContain(phrase)
        }
        const readme = rawOf('/README.md')
        for (const phrase of stale) {
            expect(readme, `README ${phrase}`).not.toContain(phrase)
        }
    })

    it('§7 写清六档排序含 createdAt、截止日筛选、显示更多不限 5000、计数口径；§18 同步', () => {
        const features = rawOf('/FEATURES.md')
        const section7 = features.slice(
            features.indexOf('## 7. 搜索'),
            features.indexOf('## 8. 导出')
        )
        expect(section7).toContain('创建时间')
        expect(section7).toContain('六档')
        expect(section7).toContain('截止日')
        expect(section7).toContain('显示更多')
        expect(section7).toContain('不设 5000 展示上限')
        expect(section7).toContain('已加载')
        expect(section7).toContain('已全部加载')
        const section18 = features.slice(
            features.indexOf('## 18. 已知限制'),
            features.indexOf('## 19.')
        )
        expect(section18).toContain('5 万条')
        expect(section18).not.toContain('一次性封顶 5000')
        expect(section18).not.toContain('无用户可选排序')
    })
})