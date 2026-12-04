import type { NullableString } from '@nao-todo/kernel'

// Backend api response type
export type * from './response'

// 任务提醒事件类型（原 SSE 事件，T527 迁移）
export type * from './reminder'

// 桌面端应用内自我更新契约（状态机 / 安装形态 / preload 通道）
export type * from './desktop-update'

// 视图对象基础属性
export type ViewObjectBase = {
    id: string // ID
    createdAt: string // 创建时间
    updatedAt: string // 更新时间
    deletedAt: NullableString // 删除时间
}