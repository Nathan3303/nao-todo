import { t, type LocaleKey } from '@nao-todo/shared/locales'
import type { GoAsync, GoError } from '@nao-todo/kernel'
import { type Subscriber } from '@nao-todo/shared/hooks'
import dayjs from 'dayjs'
import { NueConfirm, NueMessage } from 'nue-ui'
import {
    TaskUseCase,
    type CreateTaskViewObject,
    type TaskViewObject,
    type UpdateTaskViewObject
} from '@nao-todo/domain-task'
import { translateTaskError } from '../utils/error-message'
import { isArchivedReadOnlyError } from '../archive-gate'

/**
 * 任务操作器
 */
export class TaskHandler {
    /**
     * 任务操作器
     * @param taskUseCase 任务用例
     * @param subscriber 订阅器
     */
    constructor(
        private taskUseCase: TaskUseCase,
        private subscriber: Subscriber
    ) {}

    /**
     * 静默模式
     * @description 批量操作时置为 true，由调用方统一汇总提示，避免逐条消息刷屏
     */
    silent = false

    /**
     * 错误提示
     * @param key 错误文案键
     * @param error 错误对象
     */
    private notifyError(key: LocaleKey, error: unknown) {
        if (this.silent) return
        // 归档只读码的提示由守卫负责（本地化）；此处跳过，避免重复 + 原始错误码外泄（T191）
        if (isArchivedReadOnlyError(error)) return
        NueMessage.error(t(key, { error: `(${translateTaskError(error as GoError)})` }))
    }

    /**
     * 成功提示
     * @param key 成功文案键
     */
    private notifySuccess(key: LocaleKey) {
        if (this.silent) return
        NueMessage.success(t(key))
    }

    /**
     * 创建任务
     * @param createViewObject 创建任务视图对象
     * @returns 任务视图对象
     */
    async create(createViewObject: CreateTaskViewObject): GoAsync<void> {
        const [, createError] = await this.taskUseCase.create(createViewObject)
        if (createError !== null) {
            this.notifyError('task.createFailed', createError)
            return createError
        }
        this.notifySuccess('task.createSuccess')
        return null
    }

    /**
     * 更新任务
     * @param id 任务 ID
     * @param updateViewObject 更新任务视图对象
     * @returns 任务视图对象
     */
    async update(id: TaskViewObject['id'], updateViewObject: UpdateTaskViewObject): GoAsync<void> {
        const updateError = await this.taskUseCase.update(id, {
            ...updateViewObject,
            // 更新时间
            updatedAt: dayjs().toISOString()
        })
        if (updateError !== null) {
            this.notifyError('task.updateFailed', updateError)
            return updateError
        }
        this.notifySuccess('task.updateSuccess')
        return null
    }

    /**
     * 更新任务状态
     * @param id 任务 ID
     * @param state 任务状态
     * @returns 任务视图对象
     */
    async updateTaskState(id: TaskViewObject['id'], state: TaskViewObject['state']): GoAsync<void> {
        return await this.update(id, { state })
    }

    /**
     * 更新任务优先级
     * @param id 任务 ID
     * @param priority 任务优先级
     * @returns 任务视图对象
     */
    async updateTaskPriority(
        id: TaskViewObject['id'],
        priority: TaskViewObject['priority']
    ): GoAsync<void> {
        return await this.update(id, { priority })
    }

    /**
     * 删除任务
     * @param id 任务 ID
     * @returns 任务视图对象
     */
    async delete(id: TaskViewObject['id']): GoAsync<void> {
        const deleteError = await this.taskUseCase.delete(id)
        if (deleteError !== null) {
            this.notifyError('task.deleteFailed', deleteError)
            return deleteError
        }
        this.notifySuccess('task.deleteSuccess')
        return null
    }

    /**
     * 恢复任务
     * @param id 任务 ID
     * @returns 任务视图对象
     */
    async restore(id: TaskViewObject['id']): GoAsync<void> {
        const restoreError = await this.taskUseCase.restore(id)
        if (restoreError !== null) {
            this.notifyError('task.restoreFailed', restoreError)
            return restoreError
        }
        this.notifySuccess('task.restoreSuccess')
        return null
    }

    /** 批量归档深度（>0 时抑制逐条 RefreshData，由批次结束统一 emit 一次） */
    private archiveBatchDepth = 0

    /**
     * 批量归档开始（T885 聚合刷新）
     * @description 与 `endBatchArchive` 配对：期间 `archiveTask` 逐条执行但**不 emit**，
     *              批次结束有任意成功时由 `endBatchArchive` 统一触发 **1 次** `RefreshData`。
     */
    beginBatchArchive(): void {
        this.archiveBatchDepth += 1
    }

    /**
     * 批量归档结束（T885 聚合刷新）
     * @param anySucceeded 本批是否有成功项（无成功不刷新）
     */
    endBatchArchive(anySucceeded: boolean): void {
        if (this.archiveBatchDepth > 0) this.archiveBatchDepth -= 1
        if (this.archiveBatchDepth === 0 && anySucceeded) this.subscriber.emit('RefreshData')
    }

    /**
     * 任务归档（单任务）
     * @description 归档成功后沿用**既有全量刷新事件**（`RefreshData`）让当前视图移除本任务
     *              （列表查询默认排除已归档，重新查询即不再返回）——`T768`。
     *              批量归档期间由 `beginBatchArchive`/`endBatchArchive` 聚合为整批 1 次（`T885`）。
     * @param taskId 任务 ID
     * @returns 错误信息
     */
    async archiveTask(taskId: string): GoAsync<void> {
        const archiveError = await this.taskUseCase.archive(taskId)
        if (archiveError !== null) {
            this.notifyError('task.archiveFailed', archiveError)
            return archiveError
        }
        // 视图移除：沿用既有全量刷新（不新增事件）；批内延迟到批次结束统一 1 次
        if (this.archiveBatchDepth === 0) this.subscriber.emit('RefreshData')
        this.notifySuccess('task.archiveSuccess')
        return null
    }

    /**
     * 任务取消归档（脱归档）
     * @description 清单仍归档 ⇒ 任务移入收集箱，并提示「原清单仍归档」；
     *              清单已恢复 ⇒ 回原清单（ADR `2026-09-24-project-archive.md` §15.1）。
     * @param taskId 任务 ID
     * @returns 错误信息
     */
    async unarchiveTask(taskId: string): GoAsync<void> {
        const [payload, unarchiveError] = await this.taskUseCase.unarchive(taskId)
        if (unarchiveError !== null) {
            this.notifyError('task.unarchiveFailed', unarchiveError)
            return unarchiveError
        }
        // 移入收集箱 ⇒ 可见提醒（说明原清单仍处于归档状态）
        if (payload?.movedToInbox && !this.silent) {
            NueMessage.warn(
                `${t('task.unarchivedToInbox')} \u00b7 ${t('task.unarchivedToInboxHint')}`
            )
        }
        return null
    }

    /**
     * 任务取消放弃
     * @param id 任务 ID
     * @returns 任务视图对象
     */
    async unGiveUp(id: TaskViewObject['id']): GoAsync<void> {
        // 清空语义须用空串：服务端同步契约 nil/null=缺省不写列、""=清空置 NULL
        return await this.update(id, { isGivenUp: false, givenUpAt: '' })
    }

    /**
     * 复制任务
     * @param id 任务 ID
     * @param onSuccess 复制成功回调
     * @returns 任务视图对象
     */
    async copyTask(id: TaskViewObject['id'], onSuccess?: (taskViewObject: TaskViewObject) => void) {
        return NueConfirm({
            title: t('task.confirmCopyTitle'),
            content: t('task.confirmCopyContent'),
            confirmButtonText: t('task.confirmCopy'),
            cancelButtonText: t('common.cancel'),
            onConfirm: async () => {
                const [taskViewObject, err] = await this.taskUseCase.copy(id)
                if (err !== null) {
                    this.notifyError('task.copyFailed', err)
                    return
                }
                this.notifySuccess('task.copySuccess')
                this.subscriber.emit('AddNewTaskId', taskViewObject.id)
                onSuccess?.(taskViewObject)
            }
        })
    }
}