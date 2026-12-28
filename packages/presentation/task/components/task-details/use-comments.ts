import { t } from '@nao-todo/shared/locales'
import { unwrapError } from '@nao-todo/shared/utils/user-facing-go-error'
import { storeToRefs } from 'pinia'
import { inject, ref } from 'vue'
import { TaskCommentHandler } from '../../handlers'
import type { useTaskDetailsStore } from '../../stores'
import type { TaskViewObject } from '@nao-todo/domain-task'
import { useUserStore } from '@nao-todo/presentation-identity'
import { TASK_DETAILS_PRE_CONTEXT_KEY } from './context'

type TaskDetailsStore = ReturnType<typeof useTaskDetailsStore>

/**
 * 评论 composable
 * @description 管理任务评论的用例、处理程序、加载/重试及评论中状态。
 * @param taskDetailsStore 任务详情存储
 */
const useComments = (taskDetailsStore: TaskDetailsStore) => {
    // @context 任务详情上下文
    const { taskCommentUseCase } = inject(TASK_DETAILS_PRE_CONTEXT_KEY)!

    // @handler 任务评论处理程序
    // DEF-69：本地优先下评论写本地库，创建时从当前用户 store 补齐作者昵称/头像
    const { profile } = storeToRefs(useUserStore())
    const commentHandler = new TaskCommentHandler(taskCommentUseCase, () => ({
        nickname: profile.value?.nickname,
        avatar: profile.value?.avatar
    }))

    // @presetStates
    const {
        commentIdsComments: comments,
        commentsLoading,
        commentsError
    } = storeToRefs(taskDetailsStore)

    // @state 是否正在评论
    const isCommenting = ref(false)

    // @state 当前任务 ID
    const taskIdState: { current: TaskViewObject['id'] | null } = { current: null }

    /**
     * 加载评论
     * @param taskId 任务 ID
     */
    const loadComments = async (taskId: TaskViewObject['id']) => {
        taskIdState.current = taskId
        taskDetailsStore.setCommentsLoading(true)
        taskDetailsStore.setCommentsError('')
        const [, err] = await taskCommentUseCase.list(taskId)
        if (err !== null) {
            taskDetailsStore.setCommentsError(
                t('task.commentLoadFailed', { error: unwrapError(err) })
            )
        }
        taskDetailsStore.setCommentsLoading(false)
    }

    /**
     * 重试加载评论
     */
    const retryComments = async () => {
        if (!taskIdState.current) return
        await loadComments(taskIdState.current)
    }

    // @returns
    return {
        commentHandler,
        comments,
        commentsLoading,
        commentsError,
        isCommenting,
        loadComments,
        retryComments
    }
}

export default useComments