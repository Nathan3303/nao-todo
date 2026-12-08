import type { GetTasksOptions, TaskColumnOptions } from '@nao-todo/kernel'
import type { ViewObjectBase } from '@nao-todo/domain-base'
import type { TagViewObject } from './tag'

// 标签偏好视图对象
export type TagPreferenceViewObject = ViewObjectBase & {
    tagId: TagViewObject['id']
    viewType: string
    getTasksOptions: Partial<GetTasksOptions>
    columns: TaskColumnOptions
}