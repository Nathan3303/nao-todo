import 'fake-indexeddb/auto'
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test'
import type { TaskRecord } from '../db/local-database'
import { localDatabase } from '../db/local-database'
import { LocalTaskRepoImpl } from '../repos/task-repo-impl'
import { localSession } from '../session/local-session'

/**
 * T815 / F8 —— 区间索引形态的「主键升序复原」可杀性用例
 *
 * 背景：`deletedAt` / `starMarkAt` / `givenUpAt` 走 `above('')` 时，IndexedDB 按**索引键序**迭代，
 *      历史 `where('userId')` 整表扫描是**主键升序** ⇒ `list()` 必须显式复原主键序（`compareByTaskId`）。
 *
 * 夹具设计（关键）：让**索引键序与主键序反序**（id 升序 t001→t003，`deletedAt` / `starMarkAt` 递减）。
 * T811/T813 的主夹具里 `deletedAt = isoAt(i)` 恰好与 id 同序 ⇒ 排序是死代码、禁用复原也全绿（T814 实测）。
 * 本文件先断言「原始索引迭代确实是 id 反序」（夹具有效性），再断言仓储返回主键升序：
 * 禁用复原 ⇒ 返回原始索引序 ⇒ 必红。
 */

const USER_ID = 't815-order-user'

/** 索引键序与主键序**反序**：id 升序 vs 时间戳降序 */
const ROWS: Array<Pick<TaskRecord, 'id'> & { deletedAt: string; starMarkAt: string }> = [
    { id: 't001', deletedAt: '2026-01-03T00:00:00.000Z', starMarkAt: '' },
    { id: 't002', deletedAt: '2026-01-02T00:00:00.000Z', starMarkAt: '' },
    { id: 't003', deletedAt: '2026-01-01T00:00:00.000Z', starMarkAt: '' },
    { id: 't004', deletedAt: '', starMarkAt: '2026-01-06T00:00:00.000Z' },
    { id: 't005', deletedAt: '', starMarkAt: '2026-01-05T00:00:00.000Z' },
    { id: 't006', deletedAt: '', starMarkAt: '2026-01-04T00:00:00.000Z' }
]

const buildRow = (row: (typeof ROWS)[number]): TaskRecord => ({
    id: row.id,
    userId: USER_ID,
    parentTaskId: '',
    name: `plain:任务${row.id}`,
    description: `plain:描述${row.id}`,
    state: 'todo',
    priority: 'medium',
    startAt: '',
    endAt: '',
    projectId: 'p1',
    tags: [],
    archivedAt: '',
    starMarkAt: row.starMarkAt,
    givenUpAt: '',
    remindAt: '',
    remindRepeat: 'none',
    remindTime: '',
    remindWeekdays: [],
    checkItemCount: 0,
    commentCount: 0,
    subtaskCount: 0,
    sortId: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: row.deletedAt
})

const repo = () => new LocalTaskRepoImpl(localDatabase)

beforeAll(async () => {
    localSession.setCurrentUserId(USER_ID)
    await localDatabase.tasks.bulkPut(ROWS.map(buildRow))
}, 60_000)

afterAll(() => {
    localDatabase.close()
})

describe('T815 F8：区间索引形态的主键升序复原（反序夹具 ⇒ 禁用复原必红）', () => {
    it('夹具有效性：原始索引迭代确实是 id 反序（deletedAt / starMarkAt 区间）', async () => {
        const byDeleted = await localDatabase.tasks.where('deletedAt').above('').toArray()
        expect(byDeleted.map((r) => r.id)).toEqual(['t003', 't002', 't001'])
        const byStar = await localDatabase.tasks.where('starMarkAt').above('').toArray()
        expect(byStar.map((r) => r.id)).toEqual(['t006', 't005', 't004'])
    })

    it('isDeleted=true ⇒ 返回主键升序（非索引键序）', async () => {
        const [result, err] = await repo().list('isDeleted=true&limit=50')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(3)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(['t001', 't002', 't003'])
    })

    it('isStarMarked=true ⇒ 返回主键升序（非索引键序）', async () => {
        const [result, err] = await repo().list('isStarMarked=true&limit=50')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(3)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(['t004', 't005', 't006'])
    })
})