// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { Requester } from '@nao-todo/shared'
import { CreateTaskValueObject } from '@nao-todo/domain-task'
import { USER_JWT_LOCALSTORAGE_KEY } from '@nao-todo/domain-identity'
import { cryptoService } from '../../persistence-local/crypto/crypto-service'
import { localDatabase } from '../../persistence-local/db/local-database'
import { newLocalTaskRepository } from '../../persistence-local/repos/task-repo-impl'
import { localSession } from '../../persistence-local/session/local-session'
import { valuesEqual } from '../conflict-journal'
import { loadConflictJournal } from '../conflict-journal'
import { sameWireValue, syncPayloadMatchesServer } from '../sync-normalize'
import { syncStatus } from '../sync-status'
import { syncTracker } from '../sync-tracker'
import { SyncService } from '../sync-service'

/**
 * T811 / AC10 —— 记录层归一（`''`）**不得**在同步比对里造假冲突 / 回声写
 *
 * 真源：PRD §五「同步比较不得造假冲突」/ AC10 · ADR「后果与风险」
 *
 * 覆盖：
 *  ① 判等原语：`valuesEqual` / `sameWireValue` 把 `''` 与 `null` 视作同空值（`givenUpAt` 在列）；
 *  ② push：本地记录 `givenUpAt=''` → 载荷 null → 服务端 `serverCurrent` null ⇒ 判伪 stale = applied
 *     （写回 base、出队、不落账）；本地记录仍是 `''`（不回声改成 null）；
 *  ③ pull 回写：服务端行 null 落库后记录层仍为 `''`（行留在复合索引内）+ 不产生冲突条目。
 *
 * 比较层现状已具备空值哨兵归一（`sync-compare` / `sync-normalize`）⇒ 本用例是**回归护栏**，
 * 无需新增比较层归一（ADR「后果与风险」登记的实现选择）。
 */

const USER_ID = 't811-ac10-user'
const NEWER = '2029-06-01T00:00:00.000Z'

type RawRecord = Record<string, unknown>

const resetLocalState = async (): Promise<void> => {
    await Promise.all([
        localDatabase.projects.clear(),
        localDatabase.projectPreferences.clear(),
        localDatabase.tags.clear(),
        localDatabase.tagPreferences.clear(),
        localDatabase.tasks.clear(),
        localDatabase.taskCheckItems.clear(),
        localDatabase.taskComments.clear(),
        localDatabase.pomodoros.clear(),
        localDatabase.pomodoroRecords.clear(),
        localDatabase.users.clear(),
        localDatabase.userConfigs.clear(),
        localDatabase.meta.clear(),
        localDatabase.deletionSchedules.clear(),
        localDatabase.syncQueue.clear(),
        localDatabase.syncCursor.clear()
    ])
    localStorage.clear()
    cryptoService.lock()
    localStorage.setItem(USER_JWT_LOCALSTORAGE_KEY, 'jwt-t811-ac10')
    localSession.setCurrentUserId(USER_ID)
    await cryptoService.setup(USER_ID, 'test-password')
    syncStatus.setConflictCount(0)
}

const makeTask = async (name: string): Promise<string> => {
    const repo = newLocalTaskRepository()
    const [task, err] = await repo.create(
        new CreateTaskValueObject(
            null,
            null,
            name,
            '',
            'todo',
            'medium',
            null,
            null,
            'p-1',
            [],
            null,
            'none',
            null,
            []
        )
    )
    expect(err).toBeNull()
    return (task as { id: string }).id
}

const rawTaskOf = async (id: string): Promise<RawRecord | undefined> =>
    (await localDatabase.tasks.get(id)) as unknown as RawRecord | undefined

/** 服务端当前行：业务字段与载荷相同，但空哨兵用服务端形状（`givenUpAt` 等 = null） */
const serverRowFromPayload = (payload: RawRecord, over: Partial<RawRecord> = {}): RawRecord => {
    const { baseUpdatedAt: _base, ...rest } = payload
    return {
        ...rest,
        deletedAt: null,
        archivedAt: null,
        starMarkAt: null,
        givenUpAt: null,
        remindAt: '',
        remindTime: '',
        remindRepeat: 'none',
        remindWeekdays: null,
        updatedAt: NEWER,
        ...over
    }
}

const pullEnvelope = (tasks: RawRecord[] = []) => ({
    code: 90020,
    message: 'ok',
    data: {
        data: {
            tasks: { items: tasks, total: tasks.length, nextCursor: '', nextCursorId: '' }
        },
        serverTime: String(Date.now())
    }
})

const newService = (post: (url: string, body: unknown) => Promise<unknown>) =>
    new SyncService({
        post,
        get: async () => ({ data: {} }),
        put: async () => ({ data: {} }),
        delete: async () => ({ data: {} })
    } as unknown as Requester)

/** push 一次；`build` 从本次实际载荷派生服务端回执 */
const pushOnce = async (
    id: string,
    build: (payload: RawRecord) => { serverCurrent: RawRecord; outcome: string }
): Promise<RawRecord> => {
    let pushed: RawRecord = {}
    const post = vi.fn(async (url: string, body: unknown) => {
        if (url !== '/sync/push') return { data: pullEnvelope() }
        const payload = ((body as { tasks?: RawRecord[] }).tasks ?? [])[0]!
        pushed = payload
        const { serverCurrent, outcome } = build(payload)
        return {
            data: {
                code: 90010,
                message: 'ok',
                data: {
                    results: [
                        { table: 'tasks', id, outcome, serverUpdatedAt: NEWER, serverCurrent }
                    ],
                    serverTime: String(Date.now())
                }
            }
        }
    })
    await newService(post as unknown as (url: string, body: unknown) => Promise<unknown>).pushAll()
    return pushed
}

beforeEach(async () => {
    await resetLocalState()
})

describe('T811 AC10：记录层 "" 与 null 在同步判等 / 回写中不造假冲突', () => {
    it('判等原语：空值哨兵归一（givenUpAt 在列）', () => {
        expect(valuesEqual('', null)).toBe(true)
        expect(valuesEqual(null, '')).toBe(true)
        expect(sameWireValue('', null)).toBe(true)
        expect(sameWireValue(null, '')).toBe(true)
        expect(
            syncPayloadMatchesServer(
                { givenUpAt: '', deletedAt: '', archivedAt: '' },
                { givenUpAt: null, deletedAt: null, archivedAt: null }
            )
        ).toBe(true)
        // ⛔ 非空值不得被当成空
        expect(valuesEqual('2026-01-01T00:00:00.000Z', null)).toBe(false)
    })

    it('push 伪 stale（serverCurrent givenUpAt=null）⇒ applied：不落账 + base 写回 + 记录层仍为 ""', async () => {
        const id = await makeTask('T811 AC10 任务')
        const before = await rawTaskOf(id)
        expect(before!.givenUpAt, '记录层未放弃 = ""').toBe('')
        expect(before!.deletedAt).toBe('')
        expect(before!.archivedAt).toBe('')

        const payload = await pushOnce(id, (p) => ({
            outcome: 'stale',
            serverCurrent: serverRowFromPayload(p)
        }))
        // 载荷走实体边界：givenUpAt = null（记录层 "" 已在读边界还原）
        expect(payload.givenUpAt).toBeNull()

        expect(await loadConflictJournal(USER_ID), '不得造假冲突').toHaveLength(0)
        expect(syncStatus.get().conflictCount).toBe(0)
        expect((await rawTaskOf(id))!.syncedServerUpdatedAt).toBe(NEWER)
        expect(await syncTracker.countDirty(USER_ID)).toBe(0)
        // 回声写防线：push 后记录层仍是 ""（复合索引仍包含该行）
        expect((await rawTaskOf(id))!.givenUpAt).toBe('')
        const inDefaultIndex = await localDatabase.tasks
            .where('[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]')
            .equals([USER_ID, '', '', '', ''])
            .toArray()
        expect(inDefaultIndex.map((row) => row.id)).toContain(id)
    })

    it('pull 回写（服务端行 null）⇒ 记录层归一为 "" + 不产生冲突条目', async () => {
        const id = await makeTask('T811 AC10 拉取任务')
        // 先 applied 一次：清队列 + 落 base（此后 pull 走「本地未改」覆盖支）
        const payload = await pushOnce(id, (p) => ({
            outcome: 'applied',
            serverCurrent: serverRowFromPayload(p)
        }))
        const serverRow = serverRowFromPayload(payload, { name: '云端改名' })

        const post = vi.fn(async (url: string) => {
            if (url === '/sync/push') return { data: { code: 90010, data: { results: [] } } }
            return { data: pullEnvelope([serverRow]) }
        })
        await newService(
            post as unknown as (url: string, body: unknown) => Promise<unknown>
        ).pullAll()

        const after = await rawTaskOf(id)
        expect(after, '拉取后行必须存在').toBeTruthy()
        expect(after!.givenUpAt, '服务端 null 落库必须归一为 ""').toBe('')
        expect(after!.deletedAt).toBe('')
        expect(after!.archivedAt).toBe('')
        expect(await loadConflictJournal(USER_ID), '本地未改 ⇒ 不得造假冲突').toHaveLength(0)
        expect(syncStatus.get().conflictCount).toBe(0)

        const inDefaultIndex = await localDatabase.tasks
            .where('[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]')
            .equals([USER_ID, '', '', '', ''])
            .toArray()
        expect(inDefaultIndex.map((row) => row.id)).toContain(id)
    })
})