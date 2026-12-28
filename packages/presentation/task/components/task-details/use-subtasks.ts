import type { GoAsync } from '@nao-todo/kernel'
import { unwrapError } from '@nao-todo/shared/utils/user-facing-go-error'
import { computed, inject, onUnmounted, ref, type Ref } from 'vue'
import { useTasksLoader } from '../../hooks'
import { notifyTaskError } from '../../utils/error-message'
import type { useTaskDetailsStore } from '../../stores'
import type { TaskViewObject } from '@nao-todo/domain-task'
import { TASK_DETAILS_PRE_CONTEXT_KEY } from './context'
import type { TaskDetailsViewObject } from './types'
import { resolveSubTaskDraft } from './subtask-inheritance'

/**
 * 子任务加载器 composable
 * @description 复用 useTasksLoader，以 parentTaskId 为条件加载子任务，
 *              并将数据写入 TaskDetailsStore 中独立的子任务 store（与主任务列表隔离）。
 * @param taskDetailsStore 任务详情存储
 * @param parentTask 当前父任务详情视图对象（用于创建子任务时**快照继承** `projectId/startAt/endAt`）
 */
const useSubTasks = (
    taskDetailsStore: ReturnType<typeof useTaskDetailsStore>,
    parentTask: Ref<TaskDetailsViewObject | null>
) => {
    // @context 任务详情上下文
    const { subTaskUseCase, subscriber } = inject(TASK_DETAILS_PRE_CONTEXT_KEY)!

    // @store 适配器：将子任务 store 适配为 TaskUseCase 所需的 TaskStore 接口
    // const subTaskStore: TaskStore = {
    //     setTasks: (tasks) => taskDetailsStore.setSubTasks(tasks),
    //     updateTask: (id, update) => taskDetailsStore.updateSubTask(id, update),
    //     addTask: (task) => taskDetailsStore.addSubTask(task),
    //     addTasks: (tasks) => taskDetailsStore.addSubTasks(tasks),
    //     getTask: (id) => taskDetailsStore.getSubTask(id),
    //     removeTask: (id) => taskDetailsStore.removeSubTask(id)
    // }

    // @loader 子任务加载器（ADR R1：按组全量加载，limit = 组容量上界 100；
    //          已加载 < total 时禁用重建，避免只重建可见页导致隐藏行跳到前面）
    const SUB_TASK_GROUP_LIMIT = 100
    const subTaskLoader = useTasksLoader(subTaskUseCase, { limit: SUB_TASK_GROUP_LIMIT })

    // @state 当前父任务 ID
    const currentParentTaskId = ref<TaskViewObject['id'] | null>(null)

    // @state 子任务列表（按 sortId ASC, id ASC 展示；组内序）
    const subTasks = computed(() =>
        [...subTaskLoader.states.taskIds]
            .map((taskId) => taskDetailsStore.getTask(taskId)!)
            .filter(Boolean)
            .sort((a, b) => a.sortId - b.sortId || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    )

    // @state 子任务加载&错误状态
    const subTasksLoading = computed(() => taskDetailsStore.subTasksLoading)
    const subTasksError = computed(() => taskDetailsStore.subTasksError)
    /**
     * @state 原地刷新失败（**非阻塞**，`DEF-149`；两态编码 `string | null`）
     * @description 与列表/表格/看板/日历**同一套语义**（`DEF-148`/`T665`）：刷新失败且**有内容可保** ⇒ 只落
     *              提示条（保留已渲染行与「新增子任务」输入框），下轮成功自动消除；空原因 ⇒ 视图走
     *              `task.refreshFailedGeneric` 兜底。显示判据一律 `!== null`（空串也要可见）。
     *              ⛔ 不得把刷新失败落进阻塞式 `subTasksError`（那会整块替换内容并卸载输入框）。
     */
    const subTasksRefreshError = computed<string | null>(() => subTaskLoader.states.refreshError)

    // @state 子任务完成进度
    const subTaskProgress = computed(() => {
        const progress = subTasks.value.filter((subTask) => subTask.state === 'done').length
        const total = subTasks.value.length
        const percentage = total ? Math.floor((progress / total) * 100) : 0
        const text = total ? `已完成 ${progress}/${total}` : '暂无子任务'
        return { percentage, text }
    })

    /**
     * 加载子任务
     * @param taskId 父任务 ID
     */
    const loadSubTasks = async (taskId: TaskViewObject['id']) => {
        currentParentTaskId.value = taskId
        taskDetailsStore.setSubTasksLoading(true)
        taskDetailsStore.setSubTasksError('')
        subTaskLoader.update((states) => {
            states.taskIds.clear()
            states.pagination.page = 1
            states.isDone = false
            states.disabled = false
        })
        const [taskIds, err] = await subTaskLoader.load({ parentTaskId: taskId })
        if (err !== null) {
            taskDetailsStore.setSubTasksError('子任务获取失败：' + unwrapError(err))
        } else if (taskIds) {
            subTaskLoader.update((states) => {
                taskIds.forEach((id) => states.taskIds.add(id))
            })
        }
        taskDetailsStore.setSubTasksLoading(false)
    }

    /**
     * 失效重载（`RefreshData`）—— **原地刷新**
     * @description 同步拉取落库后的重载：**不清空**已渲染行、不置 `subTasksLoading`。
     *              否则每轮自动刷新（30s）都会把子任务区整块换成加载态（`DEF-144` 同族闪动），
     *              并冲掉「新增子任务」输入框里未提交的文字（`DEF-145` 同族输入丢失）。
     *              首次进入 / 切换任务仍走 `loadSubTasks`（正常显示 loading，不得“永不显示 loading”）。
     *              失败仍落可见错误（不得把刷新失败静默掉）。
     */
    const refreshSubTasksInPlace = async (taskId: TaskViewObject['id']) => {
        const [taskIds, err] = await subTaskLoader.load({ parentTaskId: taskId }, { silent: true })
        if (err !== null) {
            // `DEF-149`：**有已渲染行** ⇒ 只落非阻塞 `refreshError`（由加载器写入；内容与输入框保留）；
            // **无内容可保**（0 条）⇒ 仍落阻塞式错误（不得把真错误静默掉）。
            if (subTaskLoader.states.taskIds.size === 0) {
                taskDetailsStore.setSubTasksError('子任务获取失败：' + unwrapError(err))
            }
            return
        }
        if (taskIds) {
            subTaskLoader.update((states) => {
                states.taskIds = new Set(taskIds)
            })
        }
        // 刷新成功 ⇒ 清掉可能残留的阻塞错误（下轮成功自动消除，不刷屏）
        taskDetailsStore.setSubTasksError('')
    }

    /**
     * 重试加载子任务
     */
    const retrySubTasks = async () => {
        if (!currentParentTaskId.value) return
        await loadSubTasks(currentParentTaskId.value)
    }

    /**
     * 失效通路（DEF-STORE-06 方向 2）：订阅应用级 `RefreshData`（由 store-invalidation hub 派发），
     * 以当前父任务 id **原地重取**（`refreshSubTasksInPlace`：不清空/不置 loading —— `DEF-144`）
     * 而非走 `loadSubTasks`（后者会清空并显示加载态，仅用于首次进入 / 切换任务）。
     * 组件作用域订阅 ⇒ 卸载时必须反订阅（防泄漏/重复重取）。
     */
    const onRefresh = () => {
        if (!currentParentTaskId.value) return
        void refreshSubTasksInPlace(currentParentTaskId.value)
    }
    subscriber.subscribe('RefreshData', onRefresh)
    onUnmounted(() => subscriber.unsubscribe('RefreshData', onRefresh))

    /**
     * 创建子任务
     * @description 以当前父任务 ID 创建子任务，成功后将新任务 ID 追加到加载器列表，
     *              使其即时展示于子任务列表末尾。
     *              `projectId`/`startAt`/`endAt` 由 `resolveSubTaskDraft()` 从父任务视图对象
     *              **创建时快照**继承（TASK-01 R1–R5；规则见 subtask-inheritance.ts）
     * @param name 子任务名称
     */
    const createSubTask = async (name: TaskViewObject['name']): GoAsync<void> => {
        if (!currentParentTaskId.value) return '缺少父任务 ID'
        const [task, err] = await subTaskUseCase.create(
            resolveSubTaskDraft(parentTask.value, name, currentParentTaskId.value)
        )
        if (err !== null) {
            notifyTaskError('task.createFailed', err)
            return err
        }
        subTaskLoader.update((states) => states.taskIds.add(task.id))
        return null
    }

    /**
     * 脱离父任务（提升为顶层任务）
     * @description 将子任务 parentTaskId 置空串并交由领域层守卫校验（'' = 解除父子，始终放行）；
     *              成功后从当前子任务列表即时移除，并触发 RefreshData 让顶层列表刷新出现该任务。
     * @param subTaskId 子任务 ID
     */
    const detachSubTask = async (subTaskId: TaskViewObject['id']): GoAsync<void> => {
        const err = await subTaskUseCase.update(subTaskId, { parentTaskId: '' })
        if (err !== null) return err
        subTaskLoader.update((states) => states.taskIds.delete(subTaskId))
        subscriber.emit('RefreshData')
        return null
    }

    /**
     * 重排子任务（per-group 组内拖拽）
     * @description 重建守卫（ADR R1）：已加载数 < 分页 total（未取尽）或组 > 65 行 ⇒ 禁用重建，
     *              仅允许单条浮动赋值；否则允许本组重建。
     * @param originalId 被拖拽子任务 ID
     * @param boundId 目标子任务 ID
     * @param isBefore 是否插入到目标之前
     */
    const resortSubTasks = async (
        originalId: TaskViewObject['id'],
        boundId: TaskViewObject['id'],
        isBefore: boolean
    ) => {
        const loadedCount = subTasks.value.length
        const total = subTaskLoader.states.pagination.total
        const allowRebuild = loadedCount >= total && total <= 65
        const err = await subTaskUseCase.resort(originalId, boundId, isBefore, { allowRebuild })
        if (err !== null) notifyTaskError('task.resortFailed', err)
        return err
    }

    // @returns
    return {
        subTaskUseCase,
        subTasks,
        subTasksLoading,
        subTasksError,
        subTasksRefreshError,
        subTaskProgress,
        loadSubTasks,
        retrySubTasks,
        createSubTask,
        detachSubTask,
        resortSubTasks
    }
}

export default useSubTasks