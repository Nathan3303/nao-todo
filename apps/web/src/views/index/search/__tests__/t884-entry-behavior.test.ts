// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { GetTasksOptions } from '@nao-todo/kernel'
import type { TaskViewObject } from '@nao-todo/domain-task'
import { setLocale, t } from '@nao-todo/shared/locales'
import { useTasksStore } from '@nao-todo/presentation/task'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import { nueUI } from '@/nue-ui-register'
import SearchEntry from '../entry.vue'

/**
 * T884 搜索页真实管线视图用例（AC2 计数 / AC7 已全部加载 / AC5 空词引导 / N=0 空态）
 */

const hoisted = vi.hoisted(() => ({
    calls: [] as GetTasksOptions[],
    routeQuery: {} as Record<string, string>
}))

vi.mock('vue-router', () => ({
    useRoute: () => ({ query: hoisted.routeQuery, name: 'search' }),
    useRouter: () => ({ replace: vi.fn(async () => undefined) })
}))

vi.mock('@/hooks', () => ({
    useTaskUseCase: () => ({ list: (options: GetTasksOptions) => fakeList(options) })
}))

vi.mock('@nao-todo/presentation/task', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@nao-todo/presentation/task')>()
    return {
        ...actual,
        TaskDetailsAdapter: { name: 'TaskDetailsAdapter', template: '<div class="slots-stub" />' },
        TaskTagBar: {
            name: 'TaskTagBar',
            props: ['availableTags', 'taskTagIds', 'readonly', 'small'],
            template: '<div class="tagbar-stub" />'
        }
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

vi.mock('@/components/search/aside', () => ({
    SearchAside: { name: 'SearchAside', template: '<div class="aside-stub" />' }
}))

vi.mock('@/components/search/search-filter-bar.vue', async () => {
    const { defineComponent } = await import('vue')
    return {
        default: defineComponent({
            name: 'SearchFilterBar',
            props: {
                sort: { type: Object, default: undefined },
                dueFrom: { type: String, default: '' },
                dueTo: { type: String, default: '' },
                includeNoDue: { type: Boolean, default: false }
            },
            template: '<div class="filter-bar-stub" />'
        })
    }
})

let generation = 0
let roots: TaskViewObject[] = []

const makeTask = (index: number): TaskViewObject =>
    ({
        id: `te${generation}-${String(index).padStart(5, '0')}`,
        userId: 'u1',
        parentTaskId: '',
        name: `找任务 ${index}`,
        description: '',
        state: 'todo',
        priority: 'low',
        startAt: '',
        endAt: '',
        projectId: '',
        tags: [],
        archivedAt: null,
        starMarkAt: null,
        givenUpAt: null,
        remindAt: null,
        remindRepeat: 'none',
        remindTime: null,
        remindWeekdays: [],
        isDeleted: false,
        isArchived: false,
        isStarMarked: false,
        isGivenUp: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
    }) as unknown as TaskViewObject

async function fakeList(options: GetTasksOptions) {
    hoisted.calls.push(options)
    const store = useTasksStore()
    const limit = options.limit ?? 20
    const page = options.page ?? 1
    const paged = roots.slice((page - 1) * limit, page * limit)
    store.addTasks(paged)
    return [
        {
            taskIds: paged.map((task) => task.id),
            pagination: {
                total: roots.length,
                page,
                limit,
                maxPage: Math.ceil(roots.length / limit)
            }
        },
        null
    ]
}

let wrapper: VueWrapper | null = null

const settle = async () => {
    for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        await nextTick()
    }
}

const mountEntry = async (): Promise<VueWrapper> => {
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
    await settle()
    return wrapper
}

const rowsEl = () => wrapper!.findAll('.search-row')
const moreButton = () =>
    wrapper!.findAll('button.nue-button').find((button) => button.text().includes('显示更多'))
const countText = () => wrapper!.find('.srch-count').text()

const clickMore = async () => {
    await moreButton()!.trigger('click')
    await nextTick()
}

beforeEach(() => {
    generation += 1
    setActivePinia(createPinia())
    hoisted.calls = []
    hoisted.routeQuery = { q: '找' }
    roots = []
    setLocale('zh-CN')
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('T884-02/AC7 真实管线：计数「已加载 M / 共 N 条」与「已全部加载」', () => {
    it('120 条：首屏 50/120 → 100/120 → 120/120 显示已全部加载；改词到零命中显示「共 0 条」+ 空态', async () => {
        roots = Array.from({ length: 120 }, (_, index) => makeTask(index))
        await mountEntry()

        expect(rowsEl()).toHaveLength(50)
        expect(countText()).toBe(t('search.loadedCount', { loaded: 50, total: 120 }))
        expect(moreButton()).toBeTruthy()

        await clickMore()
        expect(rowsEl()).toHaveLength(100)
        expect(countText()).toBe(t('search.loadedCount', { loaded: 100, total: 120 }))

        await clickMore()
        expect(rowsEl()).toHaveLength(120)
        expect(countText()).toBe(t('search.loadedCount', { loaded: 120, total: 120 }))
        expect(moreButton()).toBeUndefined()
        expect(wrapper!.find('.search-more__all').text()).toBe(t('search.allLoaded'))

        // 改关键词到零命中（200ms 去抖）⇒ 共 0 条 + LoadingError 空态、无旧行残留
        const input = wrapper!.find('input')
        await input.setValue('不存在的词')
        await new Promise((resolve) => setTimeout(resolve, 300))
        await nextTick()
        expect(rowsEl()).toHaveLength(0)
        expect(wrapper!.find('.search-results').exists()).toBe(false)
        expect(countText()).toBe(t('search.totalCount', { total: 0 }))
        expect(wrapper!.find('.nue-empty').exists()).toBe(true)
        expect(wrapper!.text()).toContain('不存在的词')
        expect(wrapper!.find('.search-more__all').exists()).toBe(false)
        expect(moreButton()).toBeUndefined()
    }, 15_000)
})

describe('T884-09 AC5 空关键词保持既有引导行为', () => {
    it('q=""：显示引导空态、无结果列表、无加载动作', async () => {
        roots = Array.from({ length: 10 }, (_, index) => makeTask(index))
        hoisted.routeQuery = {}
        await mountEntry()
        expect(rowsEl()).toHaveLength(0)
        expect(wrapper!.find('.search-empty').exists()).toBe(true)
        expect(wrapper!.text()).toContain(t('search.emptyHint'))
        expect(wrapper!.find('.srch-count').exists()).toBe(false)
        expect(moreButton()).toBeUndefined()
        expect(wrapper!.find('.search-results').exists()).toBe(false)
    })
})