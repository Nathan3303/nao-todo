// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, type Ref } from 'vue'
import { setLocale } from '@nao-todo/shared/locales'
import { TaskArchivedBadge } from '@nao-todo/shared/components/task-archived-badge'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import { nueUI } from '@/nue-ui-register'
import { DEFAULT_SEARCH_SORT, type SearchSort } from '@/components/search/search-sort'
import type { SearchRow } from '@/components/search/search-tasks'
import SearchEntry from '../entry.vue'

/**
 * T885-03 AC3 · 搜索行与详情归档状态三重冗余
 * 断言：图标 + 文案「已归档」+ 中性弱化色 class/token + data-archived 灰阶；不裸露 archivedAt。
 */

const hoisted = vi.hoisted(() => ({
    rows: null as unknown as Ref<SearchRow[]>,
    hasMore: null as unknown as Ref<boolean>,
    allLoaded: null as unknown as Ref<boolean>,
    resultCount: null as unknown as Ref<number>,
    sort: null as unknown as Ref<SearchSort>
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
            includeArchived: ref(true),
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
                includeArchived: true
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

const makeRow = (id: string, name: string, archived: boolean): SearchRow =>
    ({
        task: {
            id,
            name,
            description: '',
            state: 'todo',
            priority: 'low',
            projectId: '',
            tags: [],
            startAt: '',
            endAt: '',
            isArchived: archived,
            archivedAt: archived ? '2026-01-01T00:00:00.000Z' : null
        },
        nameSegments: [{ text: name, hit: true }],
        descriptionSegments: null,
        descriptionOnlyHit: false
    }) as unknown as SearchRow

let wrapper: VueWrapper | null = null

beforeEach(() => {
    setLocale('zh-CN')
    hoisted.rows.value = [makeRow('a1', '找归档任务', true), makeRow('n1', '找普通任务', false)]
    hoisted.resultCount.value = 2
    hoisted.hasMore.value = false
    hoisted.allLoaded.value = true
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('T885-03 AC3 搜索行归档徽标：图标 + 文案 + 中性弱化色', () => {
    it('仅已归档行渲染徽标（图标 +「已归档」+ data-archived 灰阶），文案不裸露 archivedAt', async () => {
        wrapper = mount(SearchEntry, {
            global: {
                plugins: [nueUI],
                provide: {
                    [INDEX_VIEW_CONTEXT_KEY as symbol]: {
                        appSubscriber: { subscribe: vi.fn(), unsubscribe: vi.fn() },
                        showTaskDetails: vi.fn(),
                        getProjectName: () => ''
                    }
                }
            }
        })
        await nextTick()
        const rows = wrapper.findAll('.search-row')
        expect(rows).toHaveLength(2)
        const archivedRow = rows[0]!
        const activeRow = rows[1]!
        expect(archivedRow.attributes('data-archived')).toBe('true')
        expect(activeRow.attributes('data-archived')).toBe('false')

        const badge = archivedRow.find('[data-archived-badge]')
        expect(badge.exists()).toBe(true)
        expect(badge.text()).toBe('已归档')
        expect(badge.find('.nue-icon').exists()).toBe(true)
        expect(badge.html()).toContain('icon-archive')
        expect(activeRow.find('[data-archived-badge]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('archivedAt')
    })
})

describe('T885-03 AC3 共享归档徽标组件（详情同口径复用）', () => {
    it('渲染图标 + 文案；支持 small 变体；带 data-archived-badge 钩子', () => {
        wrapper = mount(TaskArchivedBadge, {
            props: { label: '已归档', small: true },
            global: { plugins: [nueUI] }
        })
        expect(wrapper.attributes('data-archived-badge')).toBeDefined()
        expect(wrapper.classes()).toContain('task-archived-badge')
        expect(wrapper.classes()).toContain('task-archived-badge--small')
        expect(wrapper.text()).toBe('已归档')
        expect(wrapper.find('.nue-icon').exists()).toBe(true)
    })
})