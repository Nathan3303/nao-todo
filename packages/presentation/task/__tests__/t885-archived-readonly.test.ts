// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { NueMessage } from 'nue-ui'
import type { TaskUseCase } from '@nao-todo/domain-task'
import {
    ARCHIVED_READONLY_ERROR,
    TASK_ARCHIVE_WRITE_METHODS,
    resetArchiveGateForTest,
    withArchivedReadOnlyGuard
} from '../archive-gate'

/**
 * T885-06 AC5 已归档详情只读：写操作被 ARCHIVED_READONLY 拦截且零写入，仅 unarchive 放行
 */

afterEach(() => {
    resetArchiveGateForTest()
    vi.restoreAllMocks()
})

describe('T885-06 AC5 已归档任务写门控（唯一例外 = 取消归档）', () => {
    it('编辑/完成/收藏/评论/删除/放弃均被拦截且原方法零调用；unarchive 放行', async () => {
        vi.spyOn(NueMessage, 'warn').mockImplementation(() => {})
        const spies = {
            update: vi.fn(async () => null),
            delete: vi.fn(async () => null),
            restore: vi.fn(async () => null),
            batchUpdate: vi.fn(async () => [null, null]),
            unarchive: vi.fn(async () => null)
        }
        const guarded = withArchivedReadOnlyGuard(
            spies as unknown as object,
            TASK_ARCHIVE_WRITE_METHODS,
            { isArchivedTarget: async () => true }
        ) as unknown as TaskUseCase

        await expect(guarded.update('a1', { name: '改名' })).resolves.toBe(ARCHIVED_READONLY_ERROR)
        await expect(guarded.delete('a1')).resolves.toBe(ARCHIVED_READONLY_ERROR)
        await expect(guarded.restore('a1')).resolves.toBe(ARCHIVED_READONLY_ERROR)
        await expect(guarded.batchUpdate([{ id: 'a1', state: 'done' }])).resolves.toEqual([
            null,
            ARCHIVED_READONLY_ERROR
        ])
        expect(spies.update).not.toHaveBeenCalled()
        expect(spies.delete).not.toHaveBeenCalled()
        expect(spies.restore).not.toHaveBeenCalled()
        expect(spies.batchUpdate).not.toHaveBeenCalled()

        // 唯一例外：取消归档放行
        await expect(guarded.unarchive('a1')).resolves.toBeNull()
        expect(spies.unarchive).toHaveBeenCalledWith('a1')
    })
})