// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, type Ref } from 'vue'
import { setLocale } from '@nao-todo/shared/locales'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import { nueUI } from '@/nue-ui-register'
import { DEFAULT_SEARCH_SORT, type SearchSort } from '@/components/search/search-sort'
import type { SearchRow } from '@/components/search/search-tasks'
import SearchEntry from '../entry.vue'

/**
 * T884-13 AC9 长列表 DOM 策略（RD 声明：>500 行启用 content-visibility:auto + 挂载预算每批 500 行）
 * 断言：阈值上下类切换、10000 行初始 DOM 受预算约束（500 行）、滚动触底追加挂载、首/末挂载行交互可用。
 */

const hoisted = vi.hoisted(() => ({
    rows: null as unknown as Ref<SearchRow[]>,
    hasMore: null as unknown as Ref<boolean>,
    allLoaded: null as unknown as Ref<boolean>,
    resultCount: null as unknown as Ref<number>,
    sort: null as unknown as Ref<SearchSort>,
    showTaskDetails: vi.fn()
}))

vi.mock('vue-router', () => ({
    useRoute: () => ({ query: { q: '找' }, name: 'search' }),
    useRouter: () => ({ replace: vi.fn(async () => undefined) })
}))

vi.mock('@/components/search/use-search', async () => {
    const { ref } = await import('vue')
    const rows = ref([])
    const hasMore = ref(false)
    const allLoaded = ref(false)
    const resultCount = ref(0)
    const sort = ref<SearchSort>(DEFAULT_SEARCH_SORT)
    hoisted.rows = rows
    hoisted.hasMore = hasMore
    hoisted.allLoaded = allLoaded
    hoisted.resultCount = resultCount
    hoisted.sort = sort
    return {
        default: () => ({
            keyword: ref('找'),
            writeKeyword: vi.fn(),
            clearKeyword: vi.fn(),
            ready: ref(true),
            firstLoading: ref(false),
            error: ref(''),
            retry: vi.fn(),
            capped: ref(false),
            enumerating: ref(false),
            enumFailures: ref(0),
            enumRatePaused: ref(false),
            enumBudgetPaused: ref(false),
            rows,
            resultCount,
            hasMore,
            allLoaded,
            showMore: vi.fn(),
            filterProjectIds: ref([]),
            filterTagIds: ref([]),
            filterPriorities: ref([]),
            filterStates: ref([]),
            includeArchived: ref(false),
            filtersActive: ref(false),
            sort,
            dueFrom: ref(''),
            dueTo: ref(''),
            includeNoDue: ref(false),
            selectSortField: vi.fn(),
            selectSortOrder: vi.fn(),
            setDueFrom: vi.fn(),
            setDueTo: vi.fn(),
            clearDueRange: vi.fn(),
            toggleProjectFilter: vi.fn(),
            toggleTagFilter: vi.fn(),
            togglePriorityFilter: vi.fn(),
            toggleStateFilter: vi.fn(),
            clearFilters: vi.fn(),
            queryState: ref({
                keyword: '',
                projectIds: [],
                tagIds: [],
                priorities: [],
                states: [],
                includeArchived: false
            }),
            applyQuery: vi.fn()
        })
    }
})

vi.mock('../search-view', async () => {
    const { ref } = await import('vue')
    return {
        useSearchView: () => ({
            init: vi.fn(async () => undefined),
            isLoading: ref(false),
            error: ref(''),
            isDisplayAside: ref(true),
            switchDisplayAside: vi.fn(),
            savedSearch: {
                savedSearches: ref([]),
                add: vi.fn(),
                remove: vi.fn(),
                rename: vi.fn(),
                reorder: vi.fn()
            },
            searchHistory: {
                history: ref([]),
                record: vi.fn(),
                remove: vi.fn(),
                clear: vi.fn()
            }
        })
    }
})

vi.mock('@nao-todo/presentation/task', async () => {
    const { ref } = await import('vue')
    return {
        TaskDetailsAdapter: { name: 'TaskDetailsAdapter', template: '<div />' },
        TaskPrioritySelectOptions: ref([]),
        TaskStateSelectOptions: ref([]),
        TaskTagBar: { name: 'TaskTagBar', template: '<div />' }
    }
})

vi.mock('@nao-todo/presentation/tag', () => ({
    useTagsStore: () => ({ tags: new Map(), getTag: () => undefined })
}))

vi.mock('@/components/search/aside', () => ({
    SearchAside: { name: 'SearchAside', template: '<div />' }
}))

vi.mock('@/components/search/search-filter-bar.vue', async () => {
    const { defineComponent } = await import('vue')
    return {
        default: defineComponent({
            name: 'SearchFilterBar',
            template: '<div />'
        })
    }
})

const makeRow = (index: number): SearchRow =>
    ({
        task: {
            id: `long-${index}`,
            name: `找任务 ${index}`,
            description: '',
            state: 'todo',
            priority: 'low',
            projectId: '',
            tags: [],
            startAt: '',
            endAt: '',
            isArchived: false
        },
        nameSegments: [{ text: `找任务 ${index}`, hit: true }],
        descriptionSegments: null,
        descriptionOnlyHit: false
    }) as unknown as SearchRow

let wrapper: VueWrapper | null = null

const mountEntry = (): VueWrapper => {
    wrapper = mount(SearchEntry, {
        global: {
            plugins: [nueUI],
            provide: {
                [INDEX_VIEW_CONTEXT_KEY as symbol]: {
                    appSubscriber: { subscribe: vi.fn(), unsubscribe: vi.fn() },
                    showTaskDetails: hoisted.showTaskDetails,
                    getProjectName: () => ''
                }
            }
        }
    })
    return wrapper
}

beforeEach(() => {
    vi.clearAllMocks()
    setLocale('zh-CN')
    hoisted.rows.value = []
    hoisted.hasMore.value = false
    hoisted.allLoaded.value = false
    hoisted.resultCount.value = 0
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('T884-13 AC9 长列表 DOM 策略（content-visibility + 挂载预算，阈值 500 行）', () => {
    it('阈值边界：500 行不挂策略类且全挂；501 行挂 search-results--long 且 DOM 受预算约束 500 行', async () => {
        hoisted.rows.value = Array.from({ length: 500 }, (_, index) => makeRow(index))
        hoisted.resultCount.value = 500
        hoisted.allLoaded.value = true
        mountEntry()
        expect(wrapper!.find('.search-results').classes()).not.toContain('search-results--long')
        expect(wrapper!.findAll('.search-row')).toHaveLength(500)
        wrapper!.unmount()
        wrapper = null

        hoisted.rows.value = Array.from({ length: 501 }, (_, index) => makeRow(index))
        hoisted.resultCount.value = 501
        mountEntry()
        expect(wrapper!.find('.search-results').classes()).toContain('search-results--long')
        expect(wrapper!.findAll('.search-row')).toHaveLength(500)
    })

    it('10000 行：初始 DOM 预算 500 行可快速挂载，滚动触底追加挂载，首/末挂载行交互可用', async () => {
        const rowCount = 10_000
        hoisted.rows.value = Array.from({ length: rowCount }, (_, index) => makeRow(index))
        hoisted.resultCount.value = rowCount
        hoisted.allLoaded.value = true
        const startedAt = performance.now()
        mountEntry()
        await nextTick()
        const mountMs = performance.now() - startedAt
        // eslint-disable-next-line no-console
        console.log(
            `[T884 DOM] 10000 行初始挂载 ${mountMs.toFixed(1)}ms / DOM 行数 ${wrapper!.findAll('.search-row').length} / 总行数 ${rowCount}`
        )

        expect(wrapper!.find('.search-results').classes()).toContain('search-results--long')
        expect(wrapper!.findAll('.search-row')).toHaveLength(500)
        expect(mountMs).toBeLessThan(5_000)

        // 模拟滚动触底 ⇒ 追加下一批挂载预算（500 → 1000）
        const scroller = wrapper!.find('.search-scroll').element as HTMLElement
        Object.defineProperty(scroller, 'scrollHeight', { value: 1000, configurable: true })
        Object.defineProperty(scroller, 'clientHeight', { value: 800, configurable: true })
        Object.defineProperty(scroller, 'scrollTop', { value: 200, configurable: true })
        await wrapper!.find('.search-scroll').trigger('scroll')
        await nextTick()
        const rows = wrapper!.findAll('.search-row')
        expect(rows).toHaveLength(1000)

        // 首行与当前末挂载行点击 + 键盘 Enter（行 tabindex=0，可见焦点沿用既有 CSS）
        await rows[0]!.trigger('click')
        expect(hoisted.showTaskDetails).toHaveBeenCalledWith('long-0')
        await rows[999]!.trigger('click')
        expect(hoisted.showTaskDetails).toHaveBeenCalledWith('long-999')
        await rows[999]!.trigger('keydown', { key: 'Enter' })
        expect(hoisted.showTaskDetails).toHaveBeenCalledTimes(3)
        expect(rows[999]!.attributes('tabindex')).toBe('0')
    }, 30_000)
})