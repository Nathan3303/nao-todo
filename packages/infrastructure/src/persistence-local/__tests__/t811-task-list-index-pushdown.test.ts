import 'fake-indexeddb/auto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { NaoTodoLocalDatabase, TaskRecord } from '../db/local-database'
import { localDatabase } from '../db/local-database'
import { cryptoService } from '../crypto/crypto-service'
import { LocalTaskRepoImpl } from '../repos/task-repo-impl'
import { localSession } from '../session/local-session'

/**
 * T811 / Issue #376 —— 任务仓储 `list()` 索引下推（判据先红后绿）
 *
 * 真源：PRD `docs/prds/2026-12-03-task-list-index-pushdown.md`（AC1–AC6 / AC11）
 *      · ADR `docs/adr/2026-12-03-376-task-list-index-pushdown.md`
 *      · 架构评审 `docs/reports/376-arch-review.md`（五种形态 wired 判据 + 变异映射）
 *
 * 判据（主判据 = 结构性计数，⛔ wall 不作唯一判据）：
 *  - 记录层 materialize 行数（`toArray()` 返回行数，经 Proxy 统计）；
 *  - `taskRecordToEntity` 调用次数（module mock 计数）；
 *  - `cryptoService.decrypt` 调用次数 / 参数（`vi.spyOn`，先例 `t706-qa-spam-probe`）。
 *
 * 红线：`list()` 契约 / 返回结构 / `pagination` 语义零改动；5 万行夹具一次 seed，五个形态各自一条判据。
 */

const USER_ID = 't811-user'
const OTHER_USER = 't811-other'
const TOTAL_ROWS = 50000
const OTHER_ROWS = 1000

/** 被 mock 的 `taskRecordToEntity` 调用计数（`vi.hoisted` 供 mock 工厂引用） */
const entityCalls = vi.hoisted(() => ({ count: 0 }))

vi.mock('../converters/task', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../converters/task')>()
    return {
        ...actual,
        taskRecordToEntity: async (record: TaskRecord) => {
            entityCalls.count += 1
            return actual.taskRecordToEntity(record)
        }
    }
})

/** 记录层 materialize / count 统计（Proxy 包一层 Table/Collection） */
const stats = { materialized: 0, countCalls: 0 }

const isQuery = (value: unknown): boolean =>
    typeof value === 'object' &&
    value !== null &&
    (typeof (value as { toArray?: unknown }).toArray === 'function' ||
        typeof (value as { equals?: unknown }).equals === 'function' ||
        typeof (value as { offset?: unknown }).offset === 'function')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wrapTable = (target: any): any =>
    new Proxy(target, {
        get(t, prop) {
            if (prop === 'toArray') {
                return async () => {
                    const rows = (await t.toArray()) as unknown[]
                    stats.materialized += rows.length
                    return rows
                }
            }
            if (prop === 'count') {
                return async () => {
                    stats.countCalls += 1
                    return t.count()
                }
            }
            const value = Reflect.get(t, prop, t)
            if (typeof value !== 'function') return value
            return (...args: unknown[]) => {
                const out = value.apply(t, args)
                return isQuery(out) ? wrapTable(out) : out
            }
        }
    })

const countingDb = { tasks: wrapTable(localDatabase.tasks) } as unknown as NaoTodoLocalDatabase

const repo = () => new LocalTaskRepoImpl(countingDb)

const pad = (i: number) => String(i).padStart(6, '0')
const isoAt = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString()

/**
 * 夹具（5 万行同用户 + 1 千行他人）：
 * `i % 100` 分档 ⇒ 默认组合（未删/未归档/未放弃/顶层）占 92% = 46000 行。
 * 0–1 已删 · 2–3 已归档 · 4–5 已放弃 · 6–7 子任务 · 8–99 默认。
 */
const buildRow = (i: number, userId = USER_ID): TaskRecord => {
    const m = i % 100
    const child = m >= 6 && m < 8
    return {
        id: `t${pad(i)}`,
        userId,
        parentTaskId: child ? `t${pad(Math.max(0, i - 1))}` : '',
        name: `plain:${i % 10 === 0 ? `找${i}` : `任务${i}`}`,
        description: `plain:${i % 50 === 0 ? `找${i}描述` : `描述${i}`}`,
        state: ['todo', 'in-progress', 'done'][i % 3]!,
        priority: i % 97 === 0 ? 'dirty-value' : ['low', 'medium', 'high', 'urgent'][i % 4]!,
        startAt: i % 4 === 0 ? isoAt(i) : '',
        endAt: i % 6 === 0 ? isoAt(i) : '',
        projectId: `p${i % 5}`,
        tags: i % 9 === 0 ? ['tag-a'] : [],
        archivedAt: m >= 2 && m < 4 ? isoAt(i) : '',
        starMarkAt: i % 31 === 0 ? isoAt(i) : '',
        givenUpAt: m >= 4 && m < 6 ? isoAt(i) : '',
        remindAt: '',
        remindRepeat: 'none',
        remindTime: '',
        remindWeekdays: [],
        checkItemCount: 0,
        commentCount: 0,
        subtaskCount: 0,
        sortId: i % 7,
        createdAt: isoAt(i),
        updatedAt: isoAt(i),
        deletedAt: m < 2 ? isoAt(i) : ''
    }
}

let rows: TaskRecord[] = []

beforeAll(async () => {
    rows = Array.from({ length: TOTAL_ROWS }, (_, i) => buildRow(i))
    rows.push(...Array.from({ length: OTHER_ROWS }, (_, i) => buildRow(TOTAL_ROWS + i, OTHER_USER)))
    localSession.setCurrentUserId(USER_ID)
    await localDatabase.tasks.bulkPut(rows)
}, 180_000)

afterAll(() => {
    localDatabase.close()
})

beforeEach(() => {
    stats.materialized = 0
    stats.countCalls = 0
    entityCalls.count = 0
    vi.restoreAllMocks()
})

/** 旧实现的过滤判据（记录层明文；内容过滤用 `plain:` 前缀直取，不经过新路径） */
const plain = (value: string) => value.replace(/^plain:/, '')

const legacyFilter = (query: Record<string, string>): TaskRecord[] => {
    let records = rows.filter((r) => r.userId === USER_ID)
    records = records.filter((r) =>
        query.isDeleted === 'true'
            ? !(r.deletedAt === '' || r.deletedAt === null)
            : r.deletedAt === '' || r.deletedAt === null
    )
    if (query.includeArchived !== 'true') {
        records = records.filter((r) =>
            query.isArchived === 'true'
                ? !(r.archivedAt === '' || r.archivedAt === null)
                : r.archivedAt === '' || r.archivedAt === null
        )
    }
    if (query.isStarMarked === 'true') records = records.filter((r) => r.starMarkAt !== '')
    if (query.isStarMarked === 'false') records = records.filter((r) => r.starMarkAt === '')
    const isGivenUp = (r: TaskRecord) => Boolean(r.givenUpAt) && r.givenUpAt !== 'invalid-date'
    if (query.isGivenUp === 'true') records = records.filter(isGivenUp)
    else records = records.filter((r) => !isGivenUp(r))
    if (query.state) {
        const states = query.state.split(',').filter(Boolean)
        records = records.filter((r) => states.includes(r.state))
    }
    if (query.priority) {
        const priorities = query.priority.split(',').filter(Boolean)
        records = records.filter((r) => priorities.includes(r.priority))
    }
    if (query.projectId) records = records.filter((r) => r.projectId === query.projectId)
    const parentTaskId = query.parentTaskId ?? ''
    records = records.filter((r) => r.parentTaskId === parentTaskId)
    if (query.tagId !== undefined) records = records.filter((r) => r.tags.includes(query.tagId!))
    if (query.name !== undefined)
        records = records.filter((r) => plain(r.name).includes(query.name!))
    if (query.description !== undefined)
        records = records.filter((r) => plain(r.description).includes(query.description!))
    return records
}

/** 旧实现的排序比较器（记录层同形字段；空值排末、同档返回 0） */
const legacySort = (records: TaskRecord[], sort: string): TaskRecord[] => {
    const sep = sort.indexOf(':')
    const field = sort.slice(0, sep)
    const dir = sort.slice(sep + 1) === 'desc' ? -1 : 1
    const valueOf = (r: TaskRecord): unknown => {
        if (field === 'isDone') return r.state === 'done'
        return (r as unknown as Record<string, unknown>)[field]
    }
    return [...records].sort((a, b) => {
        const av = valueOf(a)
        const bv = valueOf(b)
        if (av === bv) return 0
        if (av === null || av === undefined) return 1
        if (bv === null || bv === undefined) return -1
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
        return (
            String(av as string | number | boolean).localeCompare(
                String(bv as string | number | boolean)
            ) * dir
        )
    })
}

const parse = (qs: string): Record<string, string> => Object.fromEntries(new URLSearchParams(qs))

describe('T811 AC1：默认组合 limit=100 ⇒ 只 materialize 100 行 / 只构造 100 个实体', () => {
    it('total 与旧实现一致、返回 100 条、materialize=100、taskRecordToEntity=100、decrypt=200', async () => {
        const expectedTotal = legacyFilter({}).length
        expect(expectedTotal).toBe(46000)

        const decrypt = vi.spyOn(cryptoService, 'decrypt')
        const started = performance.now()
        const [result, err] = await repo().list('limit=100')
        const elapsed = Math.round(performance.now() - started)

        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(expectedTotal)
        expect(result!.taskEntities).toHaveLength(100)
        // id 序 = 索引等值前缀下的主键升序（与旧实现同一集合的升序）
        expect(result!.taskEntities.map((e) => e.id)).toEqual(
            legacyFilter({})
                .slice(0, 100)
                .map((r) => r.id)
        )
        // —— 结构性主判据 ——
        expect(stats.materialized, '记录层 materialize 行数').toBe(100)
        expect(entityCalls.count, 'taskRecordToEntity 调用数').toBe(100)
        expect(decrypt.mock.calls.length, 'decrypt 调用数（name+description）').toBe(200)
        // ⛔ wall 不作断言（并行 worker / 机器负载下 flaky，T816 实测 813ms 偶发红）；
        // 只打印供人工对照：真实浏览器口径 / 同进程 pre-post 比值另测。
        console.info(`[T811 AC1] wall=${elapsed}ms（仅供对照，不作判据）`)
    })
})

describe('T811 AC2：分页第 2 页（createdAt:desc）与旧实现逐项相等', () => {
    it('ids = 旧实现全量排序后 slice(100,200)，total 与第 1 页一致', async () => {
        const expectedRecords = legacySort(legacyFilter({}), 'createdAt:desc').slice(100, 200)
        const [first] = await repo().list('limit=100&page=1&sort=createdAt:desc')
        const [second, err] = await repo().list('limit=100&page=2&sort=createdAt:desc')

        expect(err).toBeNull()
        expect(second!.taskEntities.map((e) => e.id)).toEqual(expectedRecords.map((r) => r.id))
        expect(second!.pagination!.total).toBe(first!.pagination!.total)
        expect(second!.pagination!.page).toBe(2)
    })
})

describe('T811 AC3：内容过滤无匹配 ⇒ total=0 / 空数组 / 不抛错', () => {
    it('name=不存在的词', async () => {
        const [result, err] = await repo().list('name=不存在的词')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(0)
        expect(result!.taskEntities).toEqual([])
    })
})

describe('T811 AC4：实体 getter 排序字段 ⇒ 回退旧整实体路径，结果与基线逐项相等', () => {
    it('sort=isDone:asc 不抛错、不静默错序', async () => {
        const expected = legacySort(legacyFilter({}), 'isDone:asc').map((r) => r.id)
        const [result, err] = await repo().list('sort=isDone:asc&limit=50000')
        expect(err).toBeNull()
        expect(result!.taskEntities.map((e) => e.id)).toEqual(expected)
    })
})

describe('T811 AC5：显式全量 limit=50000', () => {
    it('返回条数 = total（不被默认 limit 截断）', async () => {
        const [result, err] = await repo().list('limit=50000')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        expect(result!.taskEntities).toHaveLength(46000)
    })
})

describe('T813 F1/F2：整候选路径不再多付 `count()`（墙钟回归的结构性根因）', () => {
    it('limit=50000 ⇒ count=0、整候选一次读、ids 与旧实现逐项相等', async () => {
        const [result, err] = await repo().list('limit=50000')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        // 旧实现同口径 = 单次 `where('userId')` 全候选读取（5 万行）
        expect(stats.countCalls, 'count() 调用数').toBe(0)
        expect(stats.materialized, '记录层 materialize 行数').toBe(TOTAL_ROWS)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(legacyFilter({}).map((r) => r.id))
    })

    it('内容过滤（name / description / name+description）⇒ count=0、ids 与旧实现逐项相等', async () => {
        for (const query of [
            'name=找&limit=100',
            'description=找&limit=100',
            'name=找&description=找&limit=100'
        ]) {
            stats.materialized = 0
            stats.countCalls = 0
            const [result, err] = await repo().list(query)
            expect(err).toBeNull()
            const expected = legacyFilter(parse(query))
            expect(result!.pagination!.total).toBe(expected.length)
            expect(result!.taskEntities.map((e) => e.id)).toEqual(
                expected.slice(0, 100).map((r) => r.id)
            )
            expect(stats.countCalls, `${query} count()`).toBe(0)
            expect(stats.materialized, `${query} materialize`).toBe(TOTAL_ROWS)
        }
    })
})

describe('T813 分支选择：小窗口走 count()+页读取，大窗口走整读（两分支都必须真被走到）', () => {
    it('小窗口（limit=100）⇒ count=1、只 materialize 页内 100 行', async () => {
        const [result, err] = await repo().list('limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        expect(stats.countCalls, '小窗口必须走 count()').toBe(1)
        expect(stats.materialized, '小窗口不得整读').toBe(100)
    })

    it('大窗口（limit=25001 > PAGED_WINDOW_MAX）⇒ count=0、整候选一次读', async () => {
        const [result, err] = await repo().list('limit=25001')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        expect(result!.taskEntities).toHaveLength(25001)
        expect(stats.countCalls, '大窗口不得 count()（不得双付）').toBe(0)
        expect(stats.materialized, '大窗口整读一次').toBe(TOTAL_ROWS)
    })

    it('offset=0 且 limit 较大（1000）⇒ 仍走快路径（首屏不能被新上限误伤）', async () => {
        const [result, err] = await repo().list('limit=1000&page=1')
        expect(err).toBeNull()
        expect(result!.taskEntities).toHaveLength(1000)
        expect(result!.pagination!.total).toBe(46000)
        expect(stats.countCalls, 'offset=0 必须走 count()').toBe(1)
        expect(stats.materialized, 'offset=0 只 materialize 页内 1000 行').toBe(1000)
    })
})

describe('T815 F7：深页 offset 上限（边界含 `offset <= PAGED_OFFSET_MAX`）', () => {
    it('边界内：page=2（offset=100）⇒ 快路径（count=1、只读 100 行）', async () => {
        const [result, err] = await repo().list('page=2&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(
            legacyFilter({})
                .slice(100, 200)
                .map((r) => r.id)
        )
        expect(stats.countCalls, '边界内必须走 count()').toBe(1)
        expect(stats.materialized, '边界内只读页内行').toBe(100)
    })

    it('超上限：page=20（offset=1900）⇒ 无 count()、整读回落、ids/total 与基线全等', async () => {
        const expected = legacyFilter({})
        const [result, err] = await repo().list('page=20&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(46000)
        expect(result!.pagination!.page).toBe(20)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(
            expected.slice(1900, 2000).map((r) => r.id)
        )
        expect(stats.countCalls, '超限页不得 count()').toBe(0)
        expect(stats.materialized, '超限页整读一次').toBe(TOTAL_ROWS)
    })
})

describe('T813 F3：项目 / 状态视图按前缀索引取候选（不再读满整候选）', () => {
    it('projectId=p1 ⇒ 只读该项目行（非 46000 / 50000），total 与 ids 与旧实现一致', async () => {
        const expected = legacyFilter(parse('projectId=p1&limit=100'))
        const [result, err] = await repo().list('projectId=p1&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(expected.length)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(
            expected.slice(0, 100).map((r) => r.id)
        )
        const indexedRows = rows.filter((r) => r.projectId === 'p1').length
        expect(stats.materialized, 'projectId 索引候选行数').toBe(indexedRows)
        expect(indexedRows).toBeLessThan(TOTAL_ROWS / 2)
    })

    it('state=todo ⇒ 只读该状态行（非 46000 / 50000），total 与 ids 与旧实现一致', async () => {
        const expected = legacyFilter(parse('state=todo&limit=100'))
        const [result, err] = await repo().list('state=todo&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(expected.length)
        expect(result!.taskEntities.map((e) => e.id)).toEqual(
            expected.slice(0, 100).map((r) => r.id)
        )
        const indexedRows = rows.filter((r) => r.state === 'todo').length
        expect(stats.materialized, 'state 索引候选行数').toBe(indexedRows)
        expect(indexedRows).toBeLessThan(TOTAL_ROWS / 2)
    })
})

describe('T811 AC6：内容过滤不享受下推收益，但 total 必须正确', () => {
    it('name=找&limit=100 ⇒ total=4500，候选整读（46000），description 不参与过滤', async () => {
        const expectedTotal = legacyFilter(parse('name=找')).length
        expect(expectedTotal).toBe(4500)

        const decrypt = vi.spyOn(cryptoService, 'decrypt')
        const [result, err] = await repo().list('name=找&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(expectedTotal)
        expect(result!.taskEntities).toHaveLength(100)
        // 内容路径必须整读候选（不享受只取一页；T813 起驱动索引 = `userId`，与旧实现同口径 5 万行）
        expect(stats.materialized).toBe(TOTAL_ROWS)
        // name 逐行解密（候选数）+ 页内实体构造（name+description）
        expect(decrypt.mock.calls.length).toBeLessThanOrEqual(46000 + 200)
    })

    it('description=找 ⇒ 只对 name 命中行解密 description', async () => {
        const expectedTotal = legacyFilter(parse('name=找&description=找')).length
        const decrypt = vi.spyOn(cryptoService, 'decrypt')
        const [result, err] = await repo().list('name=找&description=找&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination!.total).toBe(expectedTotal)
        expect(result!.taskEntities).toHaveLength(100)

        const descriptionCalls = decrypt.mock.calls.filter(([arg]) =>
            /^plain:找\d+描述$/.test(String(arg))
        ).length
        // name 命中行 4500 条 + 页内 100 条实体构造；⛔ 不得对全部 46000 候选解密 description
        expect(descriptionCalls).toBeLessThanOrEqual(4600)
    })
})

describe('T811 AC11 空结果形态：total=0 / entities=[] / 不回落首页', () => {
    it('name=不存在&limit=100 ⇒ page 仍为 1，不返回默认数据', async () => {
        const [result, err] = await repo().list('name=不存在&limit=100')
        expect(err).toBeNull()
        expect(result!.pagination).toEqual({ total: 0, page: 1, limit: 100, maxPage: 1 })
        expect(result!.taskEntities).toEqual([])
    })
})