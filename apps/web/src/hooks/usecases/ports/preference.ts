/**
 * 偏好回传端口（421 P1 · 层边界收口）
 *
 * @description 转发 `preference-sync` 的 `markPreferenceDirty`（内部已按 `kind` 分派 + 无会话早退），
 *              **不做加工**；返回值保持 `Promise<void>`（调用点仍 `void`）。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.3
 */
import type { PreferenceQueueItem } from '@nao-todo/infrastructure/src/persistence-local/db/local-database'
import { markPreferenceDirty } from '@nao-todo/infrastructure/src/persistence-sync/preference-sync'

/** 偏好单元（= 偏好队列 `kind`，单一真源） */
export type PreferenceUnit = PreferenceQueueItem['kind']

export interface PreferencePort {
    /** 标记偏好脏（入偏好队列，整快照回传） */
    markDirty(kind: PreferenceUnit, projectId?: string, tagId?: string): Promise<void>
}

/** 偏好端口实现（web；desktop 经同名文件一行 re-export） */
export const preferencePort: PreferencePort = {
    markDirty: (kind, projectId, tagId) => markPreferenceDirty(kind, projectId, tagId)
}