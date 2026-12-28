// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { NueMessage } from 'nue-ui'
import { defineComponent, h } from 'vue'
import type { Subscriber } from '@nao-todo/shared'
import type { TaskUseCase, TaskViewObject } from '@nao-todo/domain-task'
import { TaskErrorCode } from '@nao-todo/domain-task'
import { useTasksStore } from '../stores'
import { TaskHandler } from '../handlers/task'
import TaskMultiSelectPanel from '../components/multi-select/task-multi-select-panel.vue'

/**
 * T885 目标用例 · 批量面板归档入口（AC1 / AC2 / AC4 / AC7）
 * 真实挂载面板 + 真实 TaskHandler / useBatchExecutor；按任务 ID 注入归档失败。
 */

const confirmState = vi.hoisted(() => ({ canceled: false as boolean }))

vi.mock('nue-ui', async (importOriginal) => {
    const actual = await importOriginal<typeof import('nue-ui')>()
    return {
        ...actual,
        NueConfirm: vi.fn(async () => [confirmState.canceled])
    }
})

const DrawerStub = defineComponent({
    name: 'NueDrawer',
    props: { modelValue: Boolean },
    emits: ['update:modelValue'],
    template: '<div class="drawer-stub"><slot /></div>'
})

const ButtonStub = defineComponent({
    name: 'NueButton',
    inheritAttrs: false,
    props: {
        disabled: Boolean,
        title: String,
        icon: String,
        theme: String
    },
    emits: ['click'],
    setup(props, { slots, attrs, emit }) {
        return () =>
            h(
                'button',
                {
                    ...attrs,
                    disabled: props.disabled,
                    title: props.title,
                    onClick: (event: MouseEvent) => emit('click', event)
                },
                slots.default?.()
            )
    }
})

const IconStub = defineComponent({
    name: 'NueIcon',
    props: { name: String, size: String },
    template: '<i class="icon-stub" :data-icon="name" aria-hidden="true" />'
})

const stubs = {
    NueDrawer: DrawerStub,
    NueButton: ButtonStub,
    NueIcon: IconStub,
    NueDiv: { template: '<div><slot /></div>' },
    NueText: { template: '<span><slot /></span>' },
    NueDivider: { template: '<hr />' },
    NueDatePicker: { template: '<div class="date-picker-stub" />' },
    TaskSelector: { template: '<div class="task-selector-stub" />' },
    TaskProjectSelector: { template: '<div class="task-project-selector-stub" />' },
    ComboBox: { template: '<div class="combo-box-stub" />' },
    Loading: { template: '<span class="loading-stub" />' }
}

const makeTask = (id: string, overrides: Partial<TaskViewObject> = {}): TaskViewObject =>
    ({
        id,
        userId: 'u1',
        parentTaskId: '',
        name: `任务 ${id}`,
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

let wrapper: VueWrapper | null = null

const mountPanel = (selectedIds: string[], handler: TaskHandler): VueWrapper => {
    wrapper = mount(TaskMultiSelectPanel, {
        props: {
            modelValue: true,
            projects: [],
            tags: [],
            selectedIds,
            taskHandler: handler
        },
        global: {
            stubs,
            config: { warnHandler: () => {} }
        }
    })
    return wrapper
}

const makeHarness = (
    tasks: TaskViewObject[],
    archiveImpl: (id: string) => Promise<string | null>
) => {
    setActivePinia(createPinia())
    const store = useTasksStore()
    tasks.forEach((task) => store.addTask(task))
    const archive = vi.fn(async (id: string) => {
        const err = await archiveImpl(id)
        if (err === null) {
            store.updateTask(id, {
                archivedAt: '2026-12-28T00:00:00.000Z',
                isArchived: true
            })
        }
        return err
    })
    const emit = vi.fn()
    const handler = new TaskHandler(
        { archive } as unknown as TaskUseCase,
        { emit, subscribe: vi.fn(), unsubscribe: vi.fn() } as unknown as Subscriber
    )
    handler.silent = true
    return { store, archive, emit, handler }
}

const archiveButton = () => wrapper!.find('[data-role="batch-archive"]')
const retryButton = () => wrapper!.find('.ms-archive-failure__retry')

beforeEach(() => {
    confirmState.canceled = false
    vi.clearAllMocks()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
})

describe('T885-01 AC1 批量归档：轻确认 + 3 项归档 + 整批仅 1 次 RefreshData', () => {
    it('确认后逐任务归档、本地状态 archived、RefreshData 恰好 1 次、成功提示并清空已选', async () => {
        const success = vi.spyOn(NueMessage, 'success').mockImplementation(() => {})
        const tasks = [makeTask('t1'), makeTask('t2'), makeTask('t3')]
        const { store, archive, emit, handler } = makeHarness(tasks, async () => null)
        mountPanel(['t1', 't2', 't3'], handler)

        await archiveButton().trigger('click')
        await flushPromises()

        expect(archive).toHaveBeenCalledTimes(3)
        expect(archive.mock.calls.map((call) => call[0])).toEqual(['t1', 't2', 't3'])
        expect(emit).toHaveBeenCalledTimes(1)
        expect(emit).toHaveBeenCalledWith('RefreshData')
        expect(tasks.map((task) => store.getTask(task.id)?.isArchived)).toEqual([true, true, true])
        expect(success).toHaveBeenCalledWith(expect.stringContaining('3'))
        expect(wrapper!.emitted('cleared')).toHaveLength(1)
        expect(wrapper!.find('[data-archive-failure]').exists()).toBe(false)
    })

    it('轻确认取消 ⇒ 不执行归档、不发刷新', async () => {
        confirmState.canceled = true
        const { archive, emit, handler } = makeHarness([makeTask('t1')], async () => null)
        mountPanel(['t1'], handler)

        await archiveButton().trigger('click')
        await flushPromises()

        expect(archive).not.toHaveBeenCalled()
        expect(emit).not.toHaveBeenCalled()
    })
})

describe('T885-02 AC2 部分失败：可读原因 + 重试只跑失败集', () => {
    it('3 选中含 1 子任务被拒：展示「已归档 2 项，1 项失败」+ 原因 + 重试；重试仅调用失败项并成功', async () => {
        vi.spyOn(NueMessage, 'success').mockImplementation(() => {})
        const tasks = [makeTask('ok1'), makeTask('sub', { parentTaskId: 'p1' }), makeTask('ok2')]
        let subAttempts = 0
        const { archive, emit, handler } = makeHarness(tasks, async (id) => {
            if (id === 'sub') {
                subAttempts += 1
                return subAttempts === 1 ? TaskErrorCode.ARCHIVE_SUBTASK_FORBIDDEN : null
            }
            return null
        })
        mountPanel(['ok1', 'sub', 'ok2'], handler)

        await archiveButton().trigger('click')
        await flushPromises()

        expect(archive.mock.calls.map((call) => call[0])).toEqual(['ok1', 'sub', 'ok2'])
        expect(emit).toHaveBeenCalledTimes(1)
        const failure = wrapper!.find('[data-archive-failure]')
        expect(failure.exists()).toBe(true)
        expect(failure.attributes('role')).toBe('alert')
        expect(failure.attributes('aria-live')).toBe('polite')
        expect(failure.text()).toContain('已归档 2 项，1 项失败')
        expect(failure.text()).toContain('子任务不支持单独归档')
        expect(failure.text()).not.toContain('ARCHIVE_SUBTASK_FORBIDDEN')
        expect(retryButton().exists()).toBe(true)
        expect(retryButton().text()).toContain('重试失败项')
        expect(retryButton().attributes('aria-label')).toContain('1')
        expect(wrapper!.emitted('cleared')).toBeUndefined()

        await retryButton().trigger('click')
        await flushPromises()

        expect(archive).toHaveBeenCalledTimes(4)
        expect(archive.mock.calls[3]![0]).toBe('sub')
        expect(archive.mock.calls.filter((call) => call[0] === 'ok1')).toHaveLength(1)
        expect(archive.mock.calls.filter((call) => call[0] === 'ok2')).toHaveLength(1)
        expect(wrapper!.find('[data-archive-failure]').exists()).toBe(false)
        expect(emit).toHaveBeenCalledTimes(2)
        expect(wrapper!.emitted('cleared')).toHaveLength(1)
    })

    it('离线/执行抛错：全部失败也给出可见失败区，执行器复位不卡死（按钮恢复可用）', async () => {
        const { archive, emit, handler } = makeHarness(
            [makeTask('t1'), makeTask('t2')],
            async () => {
                throw new Error('offline')
            }
        )
        mountPanel(['t1', 't2'], handler)

        await archiveButton().trigger('click')
        await flushPromises()

        expect(archive).toHaveBeenCalledTimes(2)
        expect(emit).not.toHaveBeenCalled()
        const failure = wrapper!.find('[data-archive-failure]')
        expect(failure.exists()).toBe(true)
        expect(failure.text()).toContain('已归档 0 项，2 项失败')
        expect((archiveButton().element as HTMLButtonElement).disabled).toBe(false)
        expect((retryButton().element as HTMLButtonElement).disabled).toBe(false)
    })
})

describe('T885-08 AC7 混合选中已归档 + 未归档：已归档幂等跳过', () => {
    it('只对未归档任务调用归档；已归档任务字段/调用零副作用；成功数 = 未归档数', async () => {
        const success = vi.spyOn(NueMessage, 'success').mockImplementation(() => {})
        const archivedAt = '2026-01-01T00:00:00.000Z'
        const tasks = [
            makeTask('a1', { archivedAt, isArchived: true, updatedAt: archivedAt }),
            makeTask('u1'),
            makeTask('u2')
        ]
        const { store, archive, emit, handler } = makeHarness(tasks, async () => null)
        mountPanel(['a1', 'u1', 'u2'], handler)

        await archiveButton().trigger('click')
        await flushPromises()

        expect(archive.mock.calls.map((call) => call[0])).toEqual(['u1', 'u2'])
        expect(emit).toHaveBeenCalledTimes(1)
        expect(store.getTask('a1')?.archivedAt).toBe(archivedAt)
        expect(store.getTask('a1')?.updatedAt).toBe(archivedAt)
        expect(store.getTask('u1')?.isArchived).toBe(true)
        expect(store.getTask('u2')?.isArchived).toBe(true)
        expect(wrapper!.find('[data-archive-failure]').exists()).toBe(false)
        expect(success).toHaveBeenCalledWith(expect.stringContaining('2'))
        expect(wrapper!.emitted('cleared')).toHaveLength(1)
    })
})