import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { CreateProjectValueObject } from '@nao-todo/domain-project'
import { QueryOptionsValueObject } from '@nao-todo/shared/valueobjects/query-options'
import { localDatabase } from '../db/local-database'
import { LocalProjectRepoImpl } from '../repos/project-repo-impl'
import { LocalTaskRepoImpl } from '../repos/task-repo-impl'
import { makeTaskVO, setup } from './local-repos-test-helpers'

/**
 * T885 目标用例 · 归档语义边界（AC4 / AC6 / AC8 / AC10）
 * 复用既有 archivedAt 字段，不新增字段/队列协议；不写子任务归档位。
 */

const toQuery = (options: Record<string, unknown>): string =>
    new QueryOptionsValueObject(options).toString()

const taskQueueIds = async (): Promise<string[]> => {
    const rows = await localDatabase.syncQueue.where('table').equals('tasks').toArray()
    return rows.map((row) => row.entityId)
}

const createTask = async (
    repo: LocalTaskRepoImpl,
    name: string,
    overrides: Parameters<typeof makeTaskVO>[0] = {}
): Promise<string> => {
    const [task, err] = await repo.create(makeTaskVO({ name, ...overrides }))
    expect(err).toBeNull()
    return task!.id
}

beforeEach(async () => {
    await setup()
})

describe('T885-04 AC4 离线本地归档立即生效并进入同步队列', () => {
    it('归档写入本地 archivedAt/updatedAt 且留下 tasks upsert 脏项（等待同步，不阻塞）', async () => {
        const repo = new LocalTaskRepoImpl()
        const taskId = await createTask(repo, '离线归档任务')
        await localDatabase.syncQueue.where('table').equals('tasks').delete()

        const err = await repo.archive(taskId)
        expect(err).toBeNull()

        const record = (await localDatabase.tasks.get(taskId))!
        expect(record.archivedAt).not.toBe('')
        expect(record.updatedAt).toBe(record.archivedAt)
        // 同步失败/离线期间队列项保留 ⇒ 本地结果不丢，恢复后可继续推送
        const queue = await localDatabase.syncQueue.where('table').equals('tasks').toArray()
        const entry = queue.find((item) => item.entityId === taskId)
        expect(entry?.action).toBe('upsert')
        expect(entry?.table).toBe('tasks')
    })
})

describe('T885-07 AC6 父任务归档覆盖子任务可见性，不写子任务 archivedAt', () => {
    it('父归档：子任务 archivedAt 保持空、无子任务队列项；取消父归档后恢复可见', async () => {
        const repo = new LocalTaskRepoImpl()
        const parentId = await createTask(repo, '父任务')
        const child1 = await createTask(repo, '子任务一', { parentTaskId: parentId })
        const child2 = await createTask(repo, '子任务二', { parentTaskId: parentId })
        await localDatabase.syncQueue.where('table').equals('tasks').delete()

        expect(await repo.archive(parentId)).toBeNull()

        // 子任务记录不被写入归档位，也不产生子任务同步脏项（不做父→子数据级联）
        const parentRecord = (await localDatabase.tasks.get(parentId))!
        const child1Record = (await localDatabase.tasks.get(child1))!
        const child2Record = (await localDatabase.tasks.get(child2))!
        expect(parentRecord.archivedAt).not.toBe('')
        expect(child1Record.archivedAt).toBe('')
        expect(child2Record.archivedAt).toBe('')
        const queued = await taskQueueIds()
        expect(queued).toContain(parentId)
        expect(queued).not.toContain(child1)
        expect(queued).not.toContain(child2)

        // 默认列表/父子不可见；取消父归档后父任务恢复默认可见
        const [defaultList] = await repo.list()
        expect(defaultList!.taskEntities.map((t) => t.id)).not.toContain(parentId)
        expect(defaultList!.taskEntities.map((t) => t.id)).not.toContain(child1)
        expect(defaultList!.taskEntities.map((t) => t.id)).not.toContain(child2)

        const [unarchiveResult, unarchiveErr] = await repo.unarchive(parentId)
        expect(unarchiveErr).toBeNull()
        expect(unarchiveResult?.movedToInbox).toBe(false)
        const [afterList] = await repo.list()
        expect(afterList!.taskEntities.map((t) => t.id)).toContain(parentId)
        // 子任务自身从未被归档 ⇒ 随父恢复可见（记录层保持原状）
        expect((await localDatabase.tasks.get(child1))!.archivedAt).toBe('')
    })
})

describe('T885-09 AC8 取消清单归档恢复清单内全部任务（含单独归档者）', () => {
    it('清单归档 → 取消归档：活动与先前单独归档任务均恢复，不误改他清单、不写删除位', async () => {
        const projectRepo = new LocalProjectRepoImpl()
        const [project, projectErr] = await projectRepo.create(
            new CreateProjectValueObject('待归档清单', 'more2', '')
        )
        expect(projectErr).toBeNull()
        const repo = new LocalTaskRepoImpl()
        const active = await createTask(repo, '活动任务', { projectId: project!.id })
        const archived = await createTask(repo, '单独归档任务', { projectId: project!.id })
        const other = await createTask(repo, '他清单任务', { projectId: 'p-other' })
        await localDatabase.tasks.put({
            ...(await localDatabase.tasks.get(archived))!,
            archivedAt: '2026-09-01T00:00:00.000Z'
        })

        expect(await repo.archiveByProjectId(project!.id)).toBeNull()
        expect(await repo.unarchiveByProjectId(project!.id)).toBeNull()

        const activeRecord = (await localDatabase.tasks.get(active))!
        const archivedRecord = (await localDatabase.tasks.get(archived))!
        const otherRecord = (await localDatabase.tasks.get(other))!
        expect(activeRecord.archivedAt).toBe('')
        expect(archivedRecord.archivedAt).toBe('')
        expect(activeRecord.deletedAt).toBe('')
        expect(archivedRecord.deletedAt).toBe('')
        expect(otherRecord.archivedAt).toBe('')

        const [defaultList] = await repo.list(toQuery({ projectId: project!.id, isDeleted: false }))
        const ids = defaultList!.taskEntities.map((t) => t.id)
        expect(ids).toContain(active)
        expect(ids).toContain(archived)
        expect(ids).not.toContain(other)
    })
})

describe('T885-10/11 AC10 取消归档回收集箱 + 归档 ≠ 删除 ≠ 放弃', () => {
    it('原清单仍归档：取消归档 → projectId=inbox + archivedAt 清空 + movedToInbox 提示；不触碰删除/放弃位', async () => {
        const projectRepo = new LocalProjectRepoImpl()
        const [project] = await projectRepo.create(
            new CreateProjectValueObject('归档清单', 'more2', '')
        )
        expect(await projectRepo.archive(project!.id)).toBeNull()
        const repo = new LocalTaskRepoImpl()
        const taskId = await createTask(repo, '归档清单任务', { projectId: project!.id })
        await localDatabase.tasks.put({
            ...(await localDatabase.tasks.get(taskId))!,
            archivedAt: '2026-09-01T00:00:00.000Z'
        })

        const [result, err] = await repo.unarchive(taskId)
        expect(err).toBeNull()
        expect(result?.movedToInbox).toBe(true)
        const record = (await localDatabase.tasks.get(taskId))!
        expect(record.archivedAt).toBe('')
        expect(record.projectId).toBe('inbox')
        expect(record.deletedAt).toBe('')
        expect(record.givenUpAt).toBe('')

        // 归档 ≠ 删除 ≠ 放弃：垃圾桶/已放弃查询均不含该任务
        const [trash] = await repo.list(toQuery({ isDeleted: true }))
        const [givenUp] = await repo.list(toQuery({ isGivenUp: true }))
        expect(trash!.taskEntities.map((t) => t.id)).not.toContain(taskId)
        expect(givenUp!.taskEntities.map((t) => t.id)).not.toContain(taskId)
    })
})