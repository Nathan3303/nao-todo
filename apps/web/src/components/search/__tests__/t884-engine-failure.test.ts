// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { GetTasksOptions } from '@nao-todo/kernel'
import type { TaskViewObject } from '@nao-todo/domain-task'
import { useTasksStore } from '@nao-todo/presentation/task'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import useSearchEngine from '../use-search'

/**
 * T884-07/08 AC4（PM 拍板 B）：
 *  - 首拉失败（无旧结果）⇒ error 置位、未就绪（入口走 LoadingError 错误态 + 重试），重试成功恢复；
 *  - 已有旧结果时刷新失败 ⇒ 保留旧结果 + 可见错误提示（不静默），重试成功清错。
 */

const hoisted = vi.hoisted(() => ({
    fail: false,
    calls: [] as GetTasksOptions[],
    routeQuery: { q: '找' } as Record<string, string>
}))

vi.mock('vue-router', () => ({
    useRoute: () => ({ query: hoisted.routeQuery, name: 'search' }),
    useRouter: () => ({ replace: vi.fn(async () => undefined) })
}))

vi.mock('@/hooks', () => ({
    useTaskUseCase: () => ({
        list: (options: GetTasksOptions) => fakeList(options)
    })
}))

let generation = 0
let roots: TaskViewObject[] = []

const makeTask = (index: number): TaskViewObject =>
    ({
        id: `tf${generation}-${String(index).padStart(5, '0')}`,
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

const fakeList = async (options: GetTasksOptions) => {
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

const settle = async () => {
    for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        await nextTick()
    }
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
    generation += 1
    setActivePinia(createPinia())
    hoisted.fail = false
    hoisted.calls = []
    hoisted.routeQuery = { q: '找' }
    roots = Array.from({ length: 60 }, (_, index) => makeTask(index))
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('T884-07/08 AC4 首拉失败与刷新失败（拍板 B）', () => {
    it('首拉失败 ⇒ error 置位且未就绪；重试成功恢复；随后刷新失败保留旧结果 + 可见错误', async () => {
        const handlers = new Map<string, () => void>()
        let engine: ReturnType<typeof useSearchEngine> | null = null
        const Host = defineComponent({
            setup() {
                engine = useSearchEngine()
                return () => h('div')
            }
        })
        // 首拉强制失败
        hoisted.fail = true
        wrapper = mount(Host, {
            global: {
                provide: {
                    [INDEX_VIEW_CONTEXT_KEY as symbol]: {
                        appSubscriber: {
                            subscribe: (event: string, cb: () => void) => {
                                handlers.set(event, cb)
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
        // 首拉失败：未就绪 + error 有值（入口据此显示 LoadingError 错误态）
        expect(engine!.ready.value).toBe(false)
        expect(engine!.firstLoading.value).toBe(false)
        expect(engine!.error.value).toContain('网络不可用')
        expect(engine!.rows.value).toHaveLength(0)

        // 重试成功
        hoisted.fail = false
        engine!.retry()
        await settle()
        expect(engine!.ready.value).toBe(true)
        expect(engine!.error.value).toBe('')
        expect(engine!.resultCount.value).toBe(60)
        expect(engine!.rows.value).toHaveLength(50)

        // 刷新失败（已有旧结果）：按拍板 B 保留旧结果 + error 可见
        hoisted.fail = true
        handlers.get('RefreshData')!()
        await settle()
        expect(engine!.ready.value).toBe(true)
        expect(engine!.error.value).toContain('网络不可用')
        expect(engine!.rows.value).toHaveLength(50)
        expect(engine!.resultCount.value).toBe(60)

        // 重试成功清错且仍可读
        hoisted.fail = false
        engine!.retry()
        await settle()
        expect(engine!.error.value).toBe('')
        expect(engine!.resultCount.value).toBe(60)
    })
})