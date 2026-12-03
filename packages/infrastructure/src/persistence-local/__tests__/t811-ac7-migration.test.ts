import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import Dexie from 'dexie'
import dayjs from 'dayjs'
import { localDatabase } from '../db/local-database'
import { taskRecordToEntity } from '../converters/task'
import { isAbsentStamp, isNotDeleted } from '../utils'

/**
 * T811 / AC7 + AC9 —— Dexie v5 → v6 迁移对账与回滚读取（等价法）
 *
 * 真源：PRD §七 AC7 / AC9 · ADR「决策 / 后果与风险」· 架构评审「数据通道与迁移路径」
 * 等价法（伪 IndexedDB 无「旧构建」可装）：
 * ① 测试内定义 **v5 Dexie 子类**（逐字照抄 `local-database.ts` 的 `version(5)` stores）
 *    → 建 v5 库 + 写旧形状行（null / undefined / 非法日期 givenUpAt）
 * ② 用项目 v6 类（`localDatabase`）打开 ⇒ `verno===6` + 索引字段全部归一 + 对账计数 + 实体读回归一
 * ③ 再用 v5 子类打开 v6 库 ⇒ 静默适配、`''` 仍被旧谓词视为空（AC9 结构性断言）
 */

const DB_NAME = 'nao-todo-desktop'

/** v5 的 16 张表 stores（逐字照抄 `local-database.ts` 的 `version(5)` 块） */
const V5_STORES: Record<string, string> = {
    projects: '&id, userId, deletedAt, archivedAt',
    projectPreferences: '&id, userId, projectId',
    tags: '&id, userId, deletedAt',
    tagPreferences: '&id, userId, tagId',
    tasks: '&id, userId, parentTaskId, projectId, state, startAt, endAt, archivedAt, starMarkAt, givenUpAt, remindAt, deletedAt',
    taskCheckItems: '&id, userId, taskId',
    taskComments: '&id, userId, taskId',
    pomodoros: '&id, userId, archivedAt, deletedAt',
    pomodoroRecords: '&id, userId, sessionId, pomodoroId, taskId, startAt, endAt',
    users: '&id, userId',
    userConfigs: '&id, userId',
    meta: '&id',
    deletionSchedules: '&id',
    syncQueue: '&id, userId, table, retryCount',
    syncCursor: '&id, userId',
    auditLogs: '++seq, userId, [userId+entity+entityId], [userId+at]'
}

class V5Database extends Dexie {
    constructor() {
        super(DB_NAME)
        this.version(5).stores(V5_STORES)
    }
}

interface SchemaCarrier {
    tables: ReadonlyArray<{
        name: string
        schema: {
            primKey: { keyPath?: string | string[] | null; name?: string | null }
            indexes: ReadonlyArray<{ name: string | null }>
        }
    }>
}

const schemaOf = (db: SchemaCarrier): Record<string, { primKey: string; indexes: string[] }> =>
    Object.fromEntries(
        db.tables.map((table) => [
            table.name,
            {
                primKey: String(table.schema.primKey.keyPath ?? table.schema.primKey.name ?? ''),
                indexes: table.schema.indexes.map((index) => String(index.name))
            }
        ])
    )

const COMPOSITE = '[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]'

const baseRow = (id: string, userId: string): Record<string, unknown> => ({
    id,
    userId,
    parentTaskId: '',
    name: `plain:${id}`,
    description: `plain:${id} 描述`,
    state: 'todo',
    priority: 'medium',
    startAt: '',
    endAt: '',
    projectId: 'p-legacy',
    tags: [],
    archivedAt: '',
    starMarkAt: '',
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
    deletedAt: ''
})

const MIXED_USER = 'legacy-mixed'
const BOUNDARY_USER = 'legacy-boundary'
const VALID_STAMP = '2026-02-03T04:05:06.000Z'

/** 旧形状：null / undefined / 非法日期（等价法必须覆盖「不会被索引」的原始值） */
const MIXED_ROWS: Record<string, unknown>[] = [
    {
        ...baseRow('mixed-null', MIXED_USER),
        parentTaskId: null,
        deletedAt: null,
        archivedAt: null,
        givenUpAt: null
    },
    {
        ...baseRow('mixed-undefined', MIXED_USER),
        parentTaskId: undefined,
        deletedAt: undefined,
        archivedAt: undefined,
        givenUpAt: undefined
    },
    {
        ...baseRow('mixed-invalid-givenup', MIXED_USER),
        givenUpAt: 'not-a-date'
    },
    {
        ...baseRow('mixed-invalid-givenup-2', MIXED_USER),
        givenUpAt: '2026-13-45T99:99:99Z'
    },
    {
        ...baseRow('mixed-valid-givenup', MIXED_USER),
        givenUpAt: VALID_STAMP
    },
    {
        ...baseRow('mixed-deleted', MIXED_USER),
        deletedAt: VALID_STAMP
    },
    {
        ...baseRow('mixed-archived', MIXED_USER),
        archivedAt: VALID_STAMP
    },
    {
        ...baseRow('mixed-child', MIXED_USER),
        parentTaskId: 'mixed-null',
        starMarkAt: null
    },
    {
        ...baseRow('mixed-star-empty', MIXED_USER),
        starMarkAt: ''
    }
]

/** 边界夹具：单用户、全默认字段（含旧形状 null/undefined，归一后应全部进复合索引前缀） */
const BOUNDARY_ROWS: Record<string, unknown>[] = [
    { ...baseRow('boundary-1', BOUNDARY_USER) },
    {
        ...baseRow('boundary-2', BOUNDARY_USER),
        parentTaskId: null,
        deletedAt: null,
        archivedAt: null,
        givenUpAt: null
    },
    {
        ...baseRow('boundary-3', BOUNDARY_USER),
        parentTaskId: undefined,
        deletedAt: undefined,
        archivedAt: undefined,
        givenUpAt: undefined
    },
    {
        ...baseRow('boundary-4', BOUNDARY_USER),
        givenUpAt: 'invalid'
    },
    { ...baseRow('boundary-5', BOUNDARY_USER) },
    { ...baseRow('boundary-6', BOUNDARY_USER) }
]

let v5Db: V5Database | null = null
let v5SchemaBefore: Record<string, { primKey: string; indexes: string[] }> = {}

const seedLegacyDatabase = async (): Promise<void> => {
    localDatabase.close()
    await Dexie.delete(DB_NAME)
    v5Db = new V5Database()
    await v5Db.open()
    expect(v5Db.verno, '夹具自检：必须以 v5 建库').toBe(5)
    await v5Db.table('tasks').bulkPut([...MIXED_ROWS, ...BOUNDARY_ROWS])
    v5SchemaBefore = schemaOf(v5Db)
    v5Db.close()
    v5Db = null
}

beforeEach(async () => {
    await seedLegacyDatabase()
})

afterEach(async () => {
    v5Db?.close()
    v5Db = null
    localDatabase.close()
    await Dexie.delete(DB_NAME)
})

describe('T811 AC7：v5 → v6 迁移（归一 + 复合索引 + 对账）', () => {
    it('① verno=6 ② 5 个索引字段均为合法键 ③ 边界用户前缀计数 == userId 计数 ④ 读回实体归一 ⑤ 其余索引逐字不变', async () => {
        await localDatabase.open()

        // ① 版本号（⛔ 不只断言「能开」）
        expect(localDatabase.verno, 'version(6) 必须真的生效').toBe(6)

        // ② 全行读回：索引字段均为合法 IDB 键（无 null/undefined/Invalid Date）
        const allRows = await localDatabase.tasks.toArray()
        expect(allRows).toHaveLength(MIXED_ROWS.length + BOUNDARY_ROWS.length)
        for (const row of allRows) {
            for (const key of ['parentTaskId', 'deletedAt', 'archivedAt', 'givenUpAt']) {
                expect(typeof row[key as keyof typeof row], `${row.id}.${key} 必须是字符串`).toBe(
                    'string'
                )
            }
            expect(
                dayjs(row.givenUpAt).isValid() || row.givenUpAt === '',
                `${row.id}.givenUpAt 只能是空串或合法日期（非法日期必须归一）`
            ).toBe(true)
        }

        // ③ 对账：边界用户（全默认字段）⇒ 复合索引前缀计数 === userId 计数
        const prefixCount = await localDatabase.tasks
            .where(COMPOSITE)
            .equals([BOUNDARY_USER, '', '', '', ''])
            .count()
        const userCount = await localDatabase.tasks.where('userId').equals(BOUNDARY_USER).count()
        expect(prefixCount, '漏归一 ⇒ 该行不进索引 ⇒ 列表不可见').toBe(userCount)
        expect(prefixCount).toBe(BOUNDARY_ROWS.length)

        // ④ 读回实体：空串不得泄漏；parentTaskId 保持 ''（既有形状）
        const nullEntity = await taskRecordToEntity((await localDatabase.tasks.get('mixed-null'))!)
        expect(nullEntity.deletedAt).toBeNull()
        expect(nullEntity.archivedAt).toBeNull()
        expect(nullEntity.givenUpAt).toBeNull()
        expect(nullEntity.parentTaskId).toBe('')

        const undefinedEntity = await taskRecordToEntity(
            (await localDatabase.tasks.get('mixed-undefined'))!
        )
        expect(undefinedEntity.deletedAt).toBeNull()
        expect(undefinedEntity.archivedAt).toBeNull()
        expect(undefinedEntity.givenUpAt).toBeNull()

        const invalidEntity = await taskRecordToEntity(
            (await localDatabase.tasks.get('mixed-invalid-givenup'))!
        )
        expect(invalidEntity.givenUpAt, '非法日期 = 未放弃 ⇒ 实体 null').toBeNull()
        const invalidRecord = await localDatabase.tasks.get('mixed-invalid-givenup')
        expect(invalidRecord!.givenUpAt, '记录层非法日期必须归一为 ""').toBe('')

        const validEntity = await taskRecordToEntity(
            (await localDatabase.tasks.get('mixed-valid-givenup'))!
        )
        expect(validEntity.givenUpAt).toBe(VALID_STAMP)

        const childRow = await localDatabase.tasks.get('mixed-child')
        expect(childRow!.parentTaskId).toBe('mixed-null')
        expect((await taskRecordToEntity(childRow!)).starMarkAt).toBeNull()

        // ⑤ v6 stores = v5 stores + 复合索引，其余索引逐字不变
        const after = schemaOf(localDatabase)
        expect(Object.keys(after).sort()).toEqual(Object.keys(v5SchemaBefore).sort())
        for (const [name, before] of Object.entries(v5SchemaBefore)) {
            if (name === 'tasks') continue
            expect(after[name], `表 ${name} 的 stores 必须逐字不变`).toEqual(before)
        }
        expect(after.tasks!.primKey).toBe(v5SchemaBefore.tasks!.primKey)
        expect(after.tasks!.indexes).toContain(COMPOSITE)
        const oldIndexes = v5SchemaBefore.tasks!.indexes
        expect(after.tasks!.indexes.filter((index) => index !== COMPOSITE)).toEqual(oldIndexes)
    })
})

describe('T811 AC9：回滚到 v5 代码读取（结构性断言）', () => {
    it('v6 库可被 v5 子类打开读取，"" 仍被旧谓词视为空', async () => {
        await localDatabase.open()
        expect(localDatabase.verno).toBe(6)
        localDatabase.close()

        v5Db = new V5Database()
        await v5Db.open()
        expect(v5Db.verno, 'v5 代码声明版本 = 5').toBe(5)

        const row = (await v5Db.table('tasks').get('mixed-null')) as Record<string, unknown>
        expect(row).toBeTruthy()
        // 旧谓词把 '' 当作空 ⇒ 回滚后列表仍能显示（不丢行）
        expect(isAbsentStamp(row.deletedAt as string)).toBe(true)
        expect(isAbsentStamp(row.archivedAt as string)).toBe(true)
        expect(isAbsentStamp(row.givenUpAt as string)).toBe(true)
        expect(isNotDeleted(row.deletedAt as string)).toBe(true)

        // 复现 AC9 手册口径：回滚期旧代码写入 null ⇒ 再次升级不会自动重跑 v6 归一（需 bump 版本）
        await v5Db.table('tasks').put({ ...row, id: 'rollback-null', archivedAt: null })
        v5Db.close()
        v5Db = null

        await localDatabase.open()
        const rollbackRow = await localDatabase.tasks.get('rollback-null')
        expect(rollbackRow!.archivedAt, 'v6 已建库 ⇒ 不会重跑归一（回滚手册的已知边界）').toBeNull()
        const rollbackIndexed = await localDatabase.tasks
            .where(COMPOSITE)
            .equals([MIXED_USER, '', '', '', ''])
            .toArray()
        expect(rollbackIndexed.map((item) => item.id)).not.toContain('rollback-null')
    })
})