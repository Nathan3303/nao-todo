import { describe, expect, it, vi } from 'vite-plus/test'
import type { Subscriber } from '@nao-todo/shared'
import { TaskErrorCode, type TaskUseCase, type TaskViewObject } from '@nao-todo/domain-task'
import { TaskHandler } from '../../../handlers/task'
import { useBatchExecutor } from '../use-batch-executor'

/**
 * T885-01/T885-08 · 批量归档聚合刷新与幂等跳过（执行器 + 真实 TaskHandler）
 * 变异点：去掉 begin/endBatchArchive 聚合 ⇒ 3 条任务触发 3 次 RefreshData（AC1 必红）。
 */

const makeHandler = (impl: (id: string) => Promise<string | null>) => {
    const archive = vi.fn(impl)
    const emit = vi.fn()
    const handler = new TaskHandler(
        { archive } as unknown as TaskUseCase,
        { emit, subscribe: vi.fn(), unsubscribe: vi.fn() } as unknown as Subscriber
    )
    handler.silent = true
    return { archive, emit, handler }
}

const makeTask = (id: string, archived = false): TaskViewObject =>
    ({
        id,
        isArchived: archived,
        archivedAt: archived ? '2026-01-01T00:00:00.000Z' : null
    }) as unknown as TaskViewObject

describe('T885-01 AC1 批量归档聚合刷新（整批仅 1 次 RefreshData）', () => {
    it('3 条全部成功 ⇒ archiveTask 逐条调用 3 次，RefreshData 恰好 1 次', async () => {
        const { archive, emit, handler } = makeHandler(async () => null)
        const { run } = useBatchExecutor({ handler, getTask: () => undefined })

        const result = await run({ kind: 'archive' }, ['t1', 't2', 't3'])

        expect(result.succeeded).toBe(3)
        expect(result.failed).toBe(0)
        expect(archive.mock.calls.map((call) => call[0])).toEqual(['t1', 't2', 't3'])
        expect(emit).toHaveBeenCalledTimes(1)
        expect(emit).toHaveBeenCalledWith('RefreshData')
        expect(result.failed).toBe(0)
    })

    it('部分失败（有成功）仍只 1 次刷新；全失败不刷新', async () => {
        const partial = makeHandler(async (id) =>
            id === 't2' ? TaskErrorCode.ARCHIVE_SUBTASK_FORBIDDEN : null
        )
        const partialRun = useBatchExecutor({ handler: partial.handler, getTask: () => undefined })
        const partialResult = await partialRun.run({ kind: 'archive' }, ['t1', 't2', 't3'])
        expect(partialResult.succeeded).toBe(2)
        expect(partialResult.failed).toBe(1)
        expect(partial.emit).toHaveBeenCalledTimes(1)

        const allFail = makeHandler(async () => TaskErrorCode.ARCHIVE_SUBTASK_FORBIDDEN)
        const failRun = useBatchExecutor({ handler: allFail.handler, getTask: () => undefined })
        const failResult = await failRun.run({ kind: 'archive' }, ['t1', 't2'])
        expect(failResult.failed).toBe(2)
        expect(allFail.emit).not.toHaveBeenCalled()
    })

    it('单任务归档路径仍每次触发 1 次 RefreshData（回归不变）', async () => {
        const { emit, handler } = makeHandler(async () => null)
        await handler.archiveTask('t1')
        await handler.archiveTask('t2')
        expect(emit).toHaveBeenCalledTimes(2)
    })
})

describe('T885-08 AC7 已归档任务幂等跳过不调用归档', () => {
    it('混合选中 1 已归档 + 2 未归档：只调用未归档，成功数=2，失败=0', async () => {
        const { archive, emit, handler } = makeHandler(async () => null)
        const tasks = new Map<string, TaskViewObject>([
            ['a1', makeTask('a1', true)],
            ['u1', makeTask('u1', false)],
            ['u2', makeTask('u2', false)]
        ])
        const { run } = useBatchExecutor({ handler, getTask: (id) => tasks.get(id) })

        const result = await run({ kind: 'archive' }, ['a1', 'u1', 'u2'])

        expect(archive.mock.calls.map((call) => call[0])).toEqual(['u1', 'u2'])
        expect(result.total).toBe(3)
        expect(result.succeeded).toBe(2)
        expect(result.failed).toBe(0)
        expect(emit).toHaveBeenCalledTimes(1)
    })
})