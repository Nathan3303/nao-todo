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
 * T884-07/08 AC4（拍板 B）入口视图：
 *  - 首拉失败（无旧结果）⇒ 整页 LoadingError 错误态 + 重试按钮，无结果残留；重试成功恢复；
 *  - 已有结果刷新失败 ⇒ 保留旧结果 + 可见「刷新失败，仍在展示上次结果」提示 + 重试。
 */

const hoisted = vi.hoisted(() => ({
    fail: false,
    calls: [] as GetTasksOptions[],
    routeQuery: { q: '找' } as Record<string, string>,
    refreshHandler: null as null | (() => void)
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
        id: `tfail${generation}-${String(index).padStart(5, '0')}`,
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
    if (hoisted.fail) return [null, new Error('网络不可用')]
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

const retryButton = () =>
    wrapper!.findAll('button').find((button) => button.text().includes(t('common.retry')))

beforeEach(() => {
    generation += 1
    setActivePinia(createPinia())
    hoisted.fail = false
    hoisted.calls = []
    hoisted.routeQuery = { q: '找' }
    roots = Array.from({ length: 60 }, (_, index) => makeTask(index))
    setLocale('zh-CN')
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('T884-07/08 AC4 入口错误态与重试（拍板 B）', () => {
    it('首拉失败显示 LoadingError 错误态 + 重试（无结果残留）；刷新失败保留旧结果 + 可见提示', async () => {
        hoisted.fail = true
        wrapper = mount(SearchEntry, {
            global: {
                plugins: [nueUI],
                provide: {
                    [INDEX_VIEW_CONTEXT_KEY as symbol]: {
                        appSubscriber: {
                            subscribe: (event: string, cb: () => void) => {
                                if (event === 'RefreshData') hoisted.refreshHandler = cb
                            },
                            unsubscribe: vi.fn()
                        },
                        showTaskDetails: vi.fn(),
                        getProjectName: () => ''
                    }
                }
            }
        })
        await settle()

        expect(wrapper.findAll('.search-row')).toHaveLength(0)
        expect(wrapper.text()).toContain('网络不可用')
        expect(retryButton()).toBeTruthy()

        // 重试成功恢复
        hoisted.fail = false
        await retryButton()!.trigger('click')
        await settle()
        expect(wrapper.findAll('.search-row')).toHaveLength(50)
        expect(wrapper.find('.srch-count').text()).toBe(
            t('search.loadedCount', { loaded: 50, total: 60 })
        )

        // 刷新失败（已有结果）：保留旧结果 + 可见提示 + 重试入口
        hoisted.fail = true
        hoisted.refreshHandler!()
        await settle()
        expect(wrapper.findAll('.search-row')).toHaveLength(50)
        expect(wrapper.text()).toContain(t('search.refreshFailed'))
        expect(retryButton()).toBeTruthy()

        // 再次重试成功清除提示
        hoisted.fail = false
        await retryButton()!.trigger('click')
        await settle()
        expect(wrapper.text()).not.toContain(t('search.refreshFailed'))
        expect(wrapper.findAll('.search-row')).toHaveLength(50)
    })
})