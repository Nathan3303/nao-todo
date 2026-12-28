// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { GetTasksOptions } from '@nao-todo/kernel'
import type { TaskViewObject } from '@nao-todo/domain-task'
import { useTasksStore } from '@nao-todo/presentation/task'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import useSearchEngine, { DISPLAY_STEP, MAX_SCAN } from '../use-search'
import { searchTasksPage } from '../search-tasks'

/**
 * T884 搜索增强二阶（T770 增量）引擎层目标用例
 * 覆盖：AC1 解除 5000 展示上限 · AC2 计数口径 · AC3 createdAt 排序 · AC6 边界 ·
 *      AC7 已全部加载 · AC8 5 万扫描上限 · AC10 条件变化回第一页 · AC14 性能/I-O 判据。
 */

const hoisted = vi.hoisted(() => ({
    list: null as unknown as (options: GetTasksOptions) => Promise<unknown>,
    calls: [] as GetTasksOptions[],
    routeQuery: {} as Record<string, string>,
    replace: vi.fn(async () => undefined)
}))

vi.mock('vue-router', () => ({
    useRoute: () => ({ query: hoisted.routeQuery, name: 'search' }),
    useRouter: () => ({ replace: hoisted.replace })
}))

vi.mock('@/hooks', () => ({
    useTaskUseCase: () => ({
        list: (options: GetTasksOptions) => hoisted.list(options)
    })
}))

let generation = 0

const makeTask = (index: number, overrides: Partial<TaskViewObject> = {}): TaskViewObject =>
    ({
        id: `t${generation}-${String(index).padStart(5, '0')}`,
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
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...overrides
    }) as unknown as TaskViewObject

let roots: TaskViewObject[] = []

const fakeList = async (options: GetTasksOptions) => {
    hoisted.calls.push(options)
    const store = useTasksStore()
    const parentTaskId = options.parentTaskId ?? ''
    const pool = parentTaskId === '' ? roots : []
    const limit = options.limit ?? 20
    const page = options.page ?? 1
    const paged = pool.slice((page - 1) * limit, page * limit)
    store.addTasks(paged)
    return [
        {
            taskIds: paged.map((task) => task.id),
            pagination: { total: pool.length, page, limit, maxPage: Math.ceil(pool.length / limit) }
        },
        null
    ]
}

type Engine = ReturnType<typeof useSearchEngine>
let engine: Engine | null = null
let wrapper: VueWrapper | null = null

const settle = async () => {
    for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        await nextTick()
    }
}

const mountEngine = async (): Promise<Engine> => {
    const Host = defineComponent({
        setup() {
            engine = useSearchEngine()
            return () => h('div')
        }
    })
    wrapper = mount(Host, {
        global: {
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
    return engine!
}

const typeKeyword = async (value: string) => {
    engine!.writeKeyword(value)
    await new Promise((resolve) => setTimeout(resolve, 260))
    await nextTick()
}

const rootCalls = () => hoisted.calls.filter((call) => (call.parentTaskId ?? '') === '')

const makeMany = (count: number, overrides?: (index: number) => Partial<TaskViewObject>) =>
    Array.from({ length: count }, (_, index) => makeTask(index, overrides?.(index) ?? {}))

beforeEach(() => {
    generation += 1
    setActivePinia(createPinia())
    hoisted.calls = []
    hoisted.routeQuery = {}
    hoisted.replace.mockClear()
    hoisted.list = fakeList
    roots = []
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    engine = null
})

describe('T884-01 AC1 解除 5000 展示上限', () => {
    it('纯函数层：5200 条在 50 / 5050 / 5200 窗口下前缀稳定、无重复无丢条', () => {
        const tasks = makeMany(5200)
        const first = searchTasksPage(tasks, '找', { limit: 50 })
        const mid = searchTasksPage(tasks, '找', { limit: 5050 })
        const all = searchTasksPage(tasks, '找', { limit: 5200 })
        expect(first.total).toBe(5200)
        expect(first.rows).toHaveLength(50)
        expect(first.truncated).toBe(true)
        expect(mid.rows).toHaveLength(5050)
        expect(mid.truncated).toBe(true)
        expect(all.rows).toHaveLength(5200)
        expect(all.truncated).toBe(false)
        const ids = new Set(all.rows.map((row) => row.task.id))
        expect(ids.size).toBe(5200)
        expect(all.rows.slice(0, 50).map((row) => row.task.id)).toEqual(
            first.rows.map((row) => row.task.id)
        )
        expect(all.rows.slice(0, 5050).map((row) => row.task.id)).toEqual(
            mid.rows.map((row) => row.task.id)
        )
    })

    it('引擎层：5200 条可连续展开超过 5000（到 5050 / 5200），id 无重复', async () => {
        roots = makeMany(5200)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.resultCount.value).toBe(5200)
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.hasMore.value).toBe(true)

        for (let i = 0; i < 100; i++) engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(5050)
        expect(engine!.hasMore.value).toBe(true)

        for (let i = 0; i < 3; i++) engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(5200)
        expect(engine!.hasMore.value).toBe(false)
        expect(engine!.allLoaded.value).toBe(true)
        expect(engine!.visibleLimit.value).toBe(5200)
        const ids = new Set(engine!.rows.value.map((row) => row.task.id))
        expect(ids.size).toBe(5200)
    }, 20_000)
})

describe('T884-02/07/11 AC2/AC7 计数与已全部加载状态', () => {
    it('120 条：首屏 50，展开只增 M 不增 N；改条件两者重算', async () => {
        roots = makeMany(120, (index) => ({
            priority: index < 30 ? 'high' : 'low'
        }))
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(120)
        expect(engine!.allLoaded.value).toBe(false)

        engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(100)
        expect(engine!.resultCount.value).toBe(120)

        engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(120)
        expect(engine!.resultCount.value).toBe(120)
        expect(engine!.allLoaded.value).toBe(true)
        expect(engine!.hasMore.value).toBe(false)

        engine!.togglePriorityFilter('high')
        await nextTick()
        expect(engine!.rows.value).toHaveLength(30)
        expect(engine!.resultCount.value).toBe(30)
        expect(engine!.allLoaded.value).toBe(true)
    })

    it('小结果 10 条：直接全部加载（M=N），无更多', async () => {
        roots = makeMany(10)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.rows.value).toHaveLength(10)
        expect(engine!.resultCount.value).toBe(10)
        expect(engine!.hasMore.value).toBe(false)
        expect(engine!.allLoaded.value).toBe(true)
    })
})

describe('T884-03 AC3 createdAt 排序档', () => {
    it('纯函数：createdAt 默认降序、升序可选；空值恒排最后；同值 id 收敛', () => {
        const tasks = [
            makeTask(1, { id: 'n1', name: '找A', createdAt: '2026-01-01T00:00:00.000Z' }),
            makeTask(2, { id: 'n2', name: '找B', createdAt: '2026-06-01T00:00:00.000Z' }),
            makeTask(3, { id: 'n3', name: '找C', createdAt: '2025-12-31T00:00:00.000Z' }),
            makeTask(4, { id: 'n4', name: '找D', createdAt: '' }),
            makeTask(5, { id: 'n0', name: '找E', createdAt: '2026-06-01T00:00:00.000Z' })
        ]
        const desc = searchTasksPage(tasks, '找', {
            sort: { field: 'createdAt', order: 'desc' }
        })
        expect(desc.rows.map((row) => row.task.id)).toEqual(['n0', 'n2', 'n1', 'n3', 'n4'])
        const asc = searchTasksPage(tasks, '找', {
            sort: { field: 'createdAt', order: 'asc' }
        })
        expect(asc.rows.map((row) => row.task.id)).toEqual(['n3', 'n1', 'n0', 'n2', 'n4'])
    })

    it('引擎：选「创建时间」默认降序、回到第一页；可切升序；URL 写入 sort=createdAt:desc', async () => {
        roots = makeMany(120, (index) => ({
            createdAt: new Date(Date.UTC(2025, 0, 1 + index)).toISOString()
        }))
        const newestId = roots[119]!.id
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(100)

        engine!.selectSortField('createdAt')
        await nextTick()
        expect(engine!.sort.value).toEqual({ field: 'createdAt', order: 'desc' })
        expect(engine!.rows.value).toHaveLength(DISPLAY_STEP)
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value[0]!.task.id).toBe(newestId)
        expect(hoisted.replace).toHaveBeenCalledWith({
            query: expect.objectContaining({ sort: 'createdAt:desc' })
        })

        engine!.selectSortOrder('asc')
        await nextTick()
        expect(engine!.sort.value).toEqual({ field: 'createdAt', order: 'asc' })
        expect(hoisted.replace).toHaveBeenLastCalledWith({
            query: expect.objectContaining({ sort: 'createdAt:asc' })
        })
    })

    it('引擎：常用搜索应用 createdAt 排序（applyQuery）后重置第一页并重排', async () => {
        roots = [
            makeTask(1, { name: '找旧', createdAt: '2025-01-01T00:00:00.000Z' }),
            makeTask(2, { name: '找新', createdAt: '2026-12-01T00:00:00.000Z' })
        ]
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        engine!.applyQuery({
            keyword: '找',
            projectIds: [],
            tagIds: [],
            priorities: [],
            states: [],
            includeArchived: false,
            sort: { field: 'createdAt', order: 'desc' }
        })
        await new Promise((resolve) => setTimeout(resolve, 260))
        await nextTick()
        expect(engine!.sort.value).toEqual({ field: 'createdAt', order: 'desc' })
        expect(engine!.rows.value[0]!.task.name).toBe('找新')
        expect(engine!.rows.value).toHaveLength(2)
    })
})

describe('T884-10 AC6 49 / 50 / 51 边界', () => {
    it('49 条：全展示、无更多、已全部加载', async () => {
        roots = makeMany(49)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.rows.value).toHaveLength(49)
        expect(engine!.hasMore.value).toBe(false)
        expect(engine!.allLoaded.value).toBe(true)
    })

    it('50 条：全展示、无更多', async () => {
        roots = makeMany(50)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.hasMore.value).toBe(false)
        expect(engine!.allLoaded.value).toBe(true)
    })

    it('51 条：首屏 50、点一次仅追加 1 条且 id 无重复、随即无更多', async () => {
        roots = makeMany(51)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.hasMore.value).toBe(true)
        engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(51)
        expect(engine!.hasMore.value).toBe(false)
        expect(engine!.allLoaded.value).toBe(true)
        expect(new Set(engine!.rows.value.map((row) => row.task.id)).size).toBe(51)
    })
})

describe('T884-12 AC8 超过 5 万仍按 MAX_SCAN 截断并提示', () => {
    it('50001 条：1 次大页（limit=50000）+ 1 次触顶探测（limit=1/page=2），capped=true', async () => {
        roots = makeMany(MAX_SCAN + 1)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        const calls = rootCalls()
        expect(calls).toHaveLength(2)
        expect(calls[0]).toMatchObject({ page: 1, limit: MAX_SCAN })
        expect(calls[1]).toMatchObject({ page: 2, limit: 1 })
        expect(engine!.capped.value).toBe(true)
        expect(engine!.resultCount.value).toBe(MAX_SCAN)
        expect(engine!.rows.value).toHaveLength(50)
    }, 20_000)
})

describe('T884-15 AC10 任一条件变化回第一页并重算计数', () => {
    it('关键词 / 四维 / 截止日 / 排序 / 已归档 均重置到 50', async () => {
        roots = makeMany(120, (index) => ({
            priority: index < 60 ? 'high' : 'low',
            endAt: '2026-05-01T00:00:00.000Z'
        }))
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        const expandTo100 = async () => {
            engine!.showMore()
            await nextTick()
            expect(engine!.rows.value).toHaveLength(100)
        }

        // 关键词（200ms 去抖）
        await expandTo100()
        await typeKeyword('找任务')
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(120)

        // 四维筛选：优先级 high
        await expandTo100()
        engine!.togglePriorityFilter('high')
        await nextTick()
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(60)
        engine!.togglePriorityFilter('high')
        await nextTick()

        // 截止日
        await expandTo100()
        engine!.setDueFrom('2026-01-01')
        await nextTick()
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(120)
        engine!.clearDueRange()
        await nextTick()

        // 排序
        await expandTo100()
        engine!.selectSortField('name')
        await nextTick()
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value).toHaveLength(50)

        // 已归档（触发重拉顶层）
        await expandTo100()
        engine!.includeArchived.value = true
        await settle()
        expect(engine!.visibleLimit.value).toBe(DISPLAY_STEP)
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(120)
    }, 20_000)
})

describe('T884-14 AC9/性能 NFR 判据', () => {
    it('5 万条过滤+计数+排序 ≤50ms（预热后取 5 次中位数并输出）', () => {
        const tasks = makeMany(50_000)
        const measure = (
            sort: { field: 'relevance'; order: 'desc' } | { field: 'createdAt'; order: 'desc' }
        ) => {
            searchTasksPage(tasks, '找', { limit: 50, sort })
            const samples: number[] = []
            for (let i = 0; i < 5; i++) {
                const startedAt = performance.now()
                const page = searchTasksPage(tasks, '找', { limit: 50, sort })
                samples.push(performance.now() - startedAt)
                expect(page.total).toBe(50_000)
                expect(page.rows).toHaveLength(50)
            }
            samples.sort((a, b) => a - b)
            return samples[2]!
        }
        const relevance = measure({ field: 'relevance', order: 'desc' })
        const createdAt = measure({ field: 'createdAt', order: 'desc' })
        // eslint-disable-next-line no-console
        console.log(
            `[T884 perf] 5 万条 median relevance=${relevance.toFixed(2)}ms createdAt=${createdAt.toFixed(2)}ms`
        )
        expect(relevance).toBeLessThanOrEqual(50)
        expect(createdAt).toBeLessThanOrEqual(50)
    }, 20_000)

    it('首屏 list 调用 1 次；showMore 零 I/O', async () => {
        roots = makeMany(120)
        hoisted.routeQuery = { q: '找' }
        await mountEngine()
        expect(rootCalls()).toHaveLength(1)
        const callsBeforeShowMore = hoisted.calls.length
        engine!.showMore()
        engine!.showMore()
        await nextTick()
        expect(engine!.rows.value).toHaveLength(120)
        expect(hoisted.calls).toHaveLength(callsBeforeShowMore)
    })
})