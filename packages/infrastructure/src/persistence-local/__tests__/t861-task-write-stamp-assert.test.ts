import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { ProjectRecord, TaskRecord } from '../db/local-database'
import { localDatabase } from '../db/local-database'
import { putWithSyncBase, putWithSyncBaseAndEnqueue } from '../repos/put-with-sync-base'
import { setup } from './local-repos-test-helpers'

/**
 * T861 / Issue #419：任务写入戳字段**运行期**断言（仅开发 / 测试生效）
 *
 * 真源：静态守卫（`t811-ac8-write-guard`）只能拦「源码里可见的裸 null」，
 * 经变量 / 函数返回值 / 外部数据进来的坏值它看不见 ⇒ 在唯一落库入口
 * `putWithSyncBase`（`putWithSyncBaseAndEnqueue` 也经它）加运行期断言：
 * 仅 `table.name === 'tasks'` 的 4 个戳字段必须是字符串
 * （`deletedAt` / `archivedAt` / `givenUpAt` = `''` 或合法 ISO；`parentTaskId` = `''` 或非空 id）。
 *
 * 三态各一条且不 SKIP：DEV=true 抛错 / DEV=false 不抛错 / 非任务表不抛错。
 */

const STAMP_FIELDS = ['deletedAt', 'archivedAt', 'givenUpAt', 'parentTaskId'] as const
const BAD_VALUES: [label: string, value: unknown][] = [
    ['null', null],
    ['undefined', undefined],
    ['number', 1],
    ['object', { at: '2026-01-01T00:00:00.000Z' }]
]

const NOW = '2026-12-08T00:00:00.000Z'

const taskRecord = (overrides: Record<string, unknown> = {}): TaskRecord =>
    ({
        id: 't861-task',
        userId: 'test-user',
        parentTaskId: '',
        deletedAt: '',
        archivedAt: '',
        givenUpAt: '',
        name: 'T861',
        ...overrides
    }) as unknown as TaskRecord

const writeTask = (record: TaskRecord) =>
    putWithSyncBaseAndEnqueue(localDatabase, localDatabase.tasks, 'tasks', record, 'upsert', NOW)

describe('T861：tasks 写入戳字段运行期断言', () => {
    beforeEach(async () => {
        await setup()
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    describe('DEV=true：坏值一律抛错（断言文本含表 / 字段 / 实际类型）', () => {
        for (const field of STAMP_FIELDS) {
            for (const [label, value] of BAD_VALUES) {
                it(`${field} = ${label} ⇒ 抛错`, async () => {
                    await expect(
                        writeTask(taskRecord({ id: `t861-${field}-${label}`, [field]: value }))
                    ).rejects.toThrow(new RegExp(`tasks.${field}.*${label}`))
                })
            }
        }

        it('deletedAt = 非 ISO 字符串 ⇒ 抛错（不是合法时间戳）', async () => {
            await expect(
                writeTask(taskRecord({ id: 't861-bad-iso', deletedAt: '2026/01/01 12:00' }))
            ).rejects.toThrow(/tasks\.deletedAt.*ISO/)
        })

        it("parentTaskId = 空白字符串 ⇒ 抛错（'' 或非空 id，不接受纯空白）", async () => {
            await expect(
                writeTask(taskRecord({ id: 't861-blank-parent', parentTaskId: '   ' }))
            ).rejects.toThrow(/tasks\.parentTaskId.*非空/)
        })
    })

    describe('DEV=false：同一坏 record 不抛错（生产不打扰）', () => {
        it('stubEnv DEV=false ⇒ 4 戳字段全 null 也写成功', async () => {
            vi.stubEnv('DEV', false)
            const record = taskRecord({
                id: 't861-dev-false',
                deletedAt: null,
                archivedAt: null,
                givenUpAt: null,
                parentTaskId: null
            })
            await expect(writeTask(record)).resolves.toBeUndefined()
            const stored = (await localDatabase.tasks.get('t861-dev-false')) as
                | Record<string, unknown>
                | undefined
            expect(stored?.deletedAt).toBeNull()
        })
    })

    describe('非任务表：null 戳不抛错', () => {
        it('projects 写 null 戳 ⇒ 正常落库', async () => {
            const project = {
                id: 't861-project',
                userId: 'test-user',
                deletedAt: null,
                archivedAt: null,
                updatedAt: NOW
            } as unknown as ProjectRecord
            await expect(
                putWithSyncBaseAndEnqueue(
                    localDatabase,
                    localDatabase.projects,
                    'projects',
                    project,
                    'upsert',
                    NOW
                )
            ).resolves.toBeUndefined()
            expect(await localDatabase.projects.get('t861-project')).toBeTruthy()
        })

        it('pomodoros 写 null 戳 ⇒ 正常落库（第二条非任务表）', async () => {
            const pomodoro = {
                id: 't861-pomodoro',
                userId: 'test-user',
                deletedAt: null,
                archivedAt: null,
                updatedAt: NOW
            } as never
            await expect(
                putWithSyncBaseAndEnqueue(
                    localDatabase,
                    localDatabase.pomodoros,
                    'pomodoros',
                    pomodoro,
                    'upsert',
                    NOW
                )
            ).resolves.toBeUndefined()
            expect(await localDatabase.pomodoros.get('t861-pomodoro')).toBeTruthy()
        })

        it('直连 putWithSyncBase(projects) 同样不受断言影响', async () => {
            const project = {
                id: 't861-project-direct',
                deletedAt: null,
                archivedAt: null
            } as unknown as ProjectRecord
            await expect(putWithSyncBase(localDatabase.projects, project)).resolves.toBeDefined()
        })
    })

    describe('防回归：表身份与合法边界（QA T862 O3）', () => {
        it('① 表身份判定读 table.name：第二个参数写错表名仍抛错', async () => {
            await expect(
                putWithSyncBaseAndEnqueue(
                    localDatabase,
                    localDatabase.tasks,
                    'projects',
                    taskRecord({ id: 't861-name-confused', deletedAt: null }),
                    'upsert',
                    NOW
                )
            ).rejects.toThrow(/tasks\.deletedAt.*null/)
        })

        it("② 合法边界不误杀：'' / ISO Z / +08:00 / 非空 parentTaskId", async () => {
            const legalRecords = [
                taskRecord({ id: 't861-legal-empty' }),
                taskRecord({ id: 't861-legal-z', deletedAt: '2026-01-01T00:00:00.000Z' }),
                taskRecord({
                    id: 't861-legal-offset',
                    archivedAt: '2026-01-01T00:00:00+08:00'
                }),
                taskRecord({ id: 't861-legal-parent', parentTaskId: 'parent-1' })
            ]
            for (const record of legalRecords) {
                await expect(writeTask(record)).resolves.toBeUndefined()
            }
        })

        it('② 非法日历日 2026-13-01 ⇒ 抛错（不是「长度像 ISO」就放行）', async () => {
            await expect(
                writeTask(
                    taskRecord({
                        id: 't861-bad-calendar',
                        deletedAt: '2026-13-01T00:00:00.000Z'
                    })
                )
            ).rejects.toThrow(/tasks\.deletedAt.*ISO/)
        })
    })
})