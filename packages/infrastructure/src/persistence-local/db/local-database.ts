import Dexie, { type Table } from 'dexie'
import { isGivenUpBy } from '@nao-todo/domain-task'
import { resolveUserIdFromStoredJwt } from '../session/local-session'

/**
 * 本地数据库记录类型
 * @description 敏感字段（name/description/content 等）以 `plain:` 直通落库（历史密文仍可真解密），
 *              结构字段（id/时间戳/状态/外键/排序/userId）明文以保索引与排序。
 *              userId 为数据归属用户（JWT payload 中的雪花 ID 字符串），多用户数据按用户隔离。
 */

export interface ProjectRecord {
    id: string
    userId: string
    name: string
    icon: string
    description: string | null
    createdAt: string
    updatedAt: string
    deletedAt: string | null
    archivedAt: string | null
    deactivedAt: string | null
    sortId: number
    taskCount: number
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
}

export interface ProjectPreferenceRecord {
    id: string
    userId: string
    projectId: string
    viewType: string
    getTasksOptions: string
    columns: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
}

export interface TagRecord {
    id: string
    userId: string
    icon: string
    name: string
    description: string
    color: string
    sortId: number
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface TagPreferenceRecord {
    id: string
    userId: string
    tagId: string
    viewType: string
    getTasksOptions: string
    columns: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
}

export interface TaskRecord {
    id: string
    userId: string
    parentTaskId: string
    name: string
    description: string
    state: string
    priority: string
    startAt: string
    endAt: string
    projectId: string
    tags: string[]
    archivedAt: string | null
    starMarkAt: string | null
    givenUpAt: string | null
    remindAt: string
    remindRepeat: string
    remindTime: string
    remindWeekdays: number[]
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    checkItemCount: number
    commentCount: number
    subtaskCount: number
    sortId: number
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface TaskCheckItemRecord {
    id: string
    userId: string
    taskId: string
    name: string
    isDone: boolean
    sortId: number
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface TaskCommentRecord {
    id: string
    userId: string
    taskId: string
    content: string
    attachments: string[]
    isTopUp: boolean
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    avatar: string
    nickname: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface PomodoroRecord {
    id: string
    userId: string
    type: number
    name: string
    description: string | null
    duration: number
    archivedAt: string | null
    totalDuration: number
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface PomodoroRecordItem {
    id: string
    userId: string
    sessionId: string
    pomodoroId: string | null
    /** 服务端 per-row 版本基线（OCC base；非索引字段 ⇒ 不 bump Dexie version / 不触 C-44） */
    syncedServerUpdatedAt?: string
    type: number
    taskId: string
    taskName: string
    description: string
    startAt: string
    endAt: string
    duration: number
    note: string | null
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface UserRecord {
    id: string
    userId: string
    email: string
    nickname: string
    avatar: string
    createdFrom: string
    role: string
    state: number
    deactivedAt: string
    lastRestoreAt: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface UserConfigRecord {
    id: string
    userId: string
    appearance: string
    createdAt: string
    updatedAt: string
    deletedAt: string | null
}

export interface MetaRecord {
    id: string
    /** 密钥包字段（仅 `key-bundle` 记录携带；迁移完成标记记录不携带） */
    salt?: string
    iv?: string
    wrappedDek?: string
    /** 明文迁移完成时间（C-47；仅迁移完成标记记录携带，非索引字段 ⇒ 不触 C-44） */
    migratedAt?: string
    /** 清库可重入标记的待清 userId（C-53；仅 `pendingWipe` 记录携带，非索引字段） */
    pendingWipe?: string
    /** 镜像完整拉取时间（T107b/C-60 冷启动离线；仅 `mirror-status` 记录携带，非索引字段） */
    mirrorPulledAt?: string
    /** 镜像是否被续拉上界截断（T107b；同上，非索引字段） */
    mirrorTruncated?: boolean
    /** 偏好队列（TASK-26/M6；仅 `${userId}:preference-queue` 记录携带，非索引字段 ⇒ 不触 C-44） */
    preferenceQueue?: PreferenceQueueItem[]
    /** 冲突记账（PS-14/DP-1；仅 `${userId}:conflict-journal` 记录携带，非索引字段 ⇒ 不触 C-44） */
    conflictJournal?: ConflictJournalEntry[]
    /** 冲突记账环形淘汰累计计数（T165/R-15；非索引字段 ⇒ 不触 C-44） */
    conflictJournalEvictedCount?: number
}

/**
 * 冲突记账项（PS-14 / DP-1）
 * @description 记录「本地待推修改被远端覆盖」或「push 被服务端 no-op」时的**败方（被覆盖方）快照**，
 *              满足「不得静默覆盖丢数据」硬约束。纯追加、有界（环形淘汰）⇒ 不 bump Dexie version / 不加索引。
 */
export interface ConflictJournalEntry {
    /**
     * 冲突类型：远端胜（pull 覆盖本地未推修改）/ 服务端 no-op / OCC base 不匹配 / ID 碰撞 / 服务端忽略 /
     * 拉取本地胜（远端版本被本地待推修改覆盖，T643 / A1）
     */
    kind: 'remote-wins' | 'push-noop' | 'stale' | 'conflict' | 'skipped' | 'pull-local-wins'
    /** 业务表名（如 'tasks'） */
    table: string
    /** 实体 id */
    entityId: string
    /** 败方（被覆盖方）实体快照（明文，沿用本地明文姿态） */
    loser: Record<string, unknown>
    /** 胜方时间（服务端 updatedAt；push-noop 为 serverUpdatedAt） */
    winnerUpdatedAt?: string
    /** 败方本地 updatedAt */
    loserUpdatedAt?: string
    /**
     * 服务端当前行快照（sync 条目形状；T643 / A2）
     * @description 仅 `stale` 回执携带 additive `serverCurrent` 时落库，供用户稍后点「保留服务端」时
     *              **离线**写回本地（无额外往返）。旧服务端无该字段 ⇒ 动作走「下次同步后生效」两态。
     */
    serverCurrent?: Record<string, unknown>
    /**
     * 冲突字段集合（T682 / M5，**additive**）：本次裁决**真正冲突**的字段名（合并域内、按合并域顺序）。
     * @description ⛔ 不改既有 `kind` / 字段形状，仅追加可选字段；缺省（旧条目 / 整行裁决）⇒ 面板回退到
     *              「败方 vs 当前」整行差异展示。提醒组冲突时含**整组四字段**（不得只记单个字段）。
     */
    conflictFields?: string[]
    /** 同一裁决重复出现次数（T643 / A1 去重：仅 `pull-local-wins` 累加） */
    occurrences?: number
    /** 败方快照是否发生过文本截断（T643 / A3；R-H：>512 字符截断并标记） */
    truncated?: boolean
    /** 被截断的字段名（T643 / A3；`truncated === true` 时非空） */
    truncatedFields?: string[]
    /** 记账时间（ISO） */
    at: string
}

/**
 * 偏好队列项（TASK-26 / M6；独立于业务 `syncQueue`）
 * @description 去重键 = 单位：`userConfig` 每用户一条；`projectPreference` 按 `projectId` 一条；
 *              `tagPreference` 按 `tagId` 一条。
 *              纯追加字段，字段语义同 `syncQueue`（`attempts`/`nextAttemptAt`/`lastErrorClass`）。
 */
export interface PreferenceQueueItem {
    kind: 'userConfig' | 'projectPreference' | 'tagPreference'
    /** 仅 `projectPreference` 携带 */
    projectId?: string
    /** 仅 `tagPreference` 携带（DP-5） */
    tagId?: string
    /** 首次入队时间（ISO；仅 UI / 队列合并顺序用，**不作 LWW 判据**） */
    createdAt: string
    /** 业务类失败累计次数（指数退避用） */
    attempts?: number
    /** 下次可推送时间（ISO；业务类退避用；缺失/过期即可推） */
    nextAttemptAt?: string | null
    /** 最近一次失败分类（网络/业务/凭证） */
    lastErrorClass?: 'network' | 'business' | 'credential'
}

export interface DeletionScheduleRecord {
    /** 主键 = 用户 ID */
    id: string
    /** 数据删除截止时间（注销成功时间 + 7 天） */
    deadline: string
    createdAt: string
}

export type SyncAction = 'upsert' | 'delete'

export interface SyncQueueRecord {
    /** 主键：`${userId}:${table}:${entityId}`，天然去重 */
    id: string
    userId: string
    table: string
    entityId: string
    action: SyncAction
    /** 本地实体 updatedAt（删除时为 deletedAt） */
    localUpdatedAt: string
    /**
     * 入队修订号（T326 / AC-T325-8）：同实体每次 `markDirty` 自增，用于推送在飞时
     * 判定「队列项是否被新写入覆盖」——**替代毫秒时间戳相等比较**，避免同 ms 新写被误删。
     * 非索引字段（纯追加）⇒ 不 bump Dexie version / 不触 C-44；旧记录缺失视为 0。
     */
    revision?: number
    /** 推送失败重试计数 */
    retryCount: number
    /** 业务/数据类失败累计次数（SHELL-06 C-44 纯追加；旧记录缺失视为 0） */
    attempts?: number
    /** 下次可推送时间（ISO；业务类退避用；缺失/过期即可推，C-39/C-44） */
    nextAttemptAt?: string | null
    /** 最近一次失败分类（SHELL-06 C-38；凭证类维持会话失效路径） */
    lastErrorClass?: 'network' | 'business' | 'credential'
    /**
     * 字段级基准（`B`，T676 / B 批 M1）：`{ 字段名: 写前值 }`，**只含本次写涉及的字段**。
     * 可选字段、非索引 ⇒ 不 bump Dexie version / 无迁移；老队列项缺失 ⇒ 下游走保守路径（不合并）。
     * ⚠️ 只在本地队列内流转，**不得**进推送载荷（`entityToPush` 键集不变）。
     */
    fieldBase?: Record<string, unknown>
    createdAt: string
    updatedAt: string
}

export interface SyncCursorRecord {
    /** 主键：`${userId}:${table}` */
    id: string
    userId: string
    table: string
    /** 上次成功增量拉取的远程 updatedAt 游标 */
    lastPullAt: string
    /** keyset 游标辅助：(updated_at, id) > (lastPullAt, lastPullId) */
    lastPullId: string
    updatedAt: string
}

/** 审计日志的动作词表（`AC7`：墓碑/归档各 1 条、动作可读） */
export type AuditAction = 'create' | 'update' | 'archive' | 'unarchive' | 'delete' | 'restore'

/** 审计日志的来源词表（`R-4`：四值固定，⛔ 不新增；新增须 PRD 评审） */
export type AuditSource = 'local-edit' | 'pull' | 'push-merge' | 'conflict-retry'

/**
 * 审计字段级 diff
 * @description `from`/`to` 只能是**同步边界的实体明文**（⛔ 记录层的可自描述前缀形状，
 *              否则界面会出现该前缀、且两侧形状不同会让判等恒假 —— `T676` 教训）。
 */
export interface AuditFieldDiff {
    field: string
    from: unknown
    to: unknown
}

/**
 * 变更审计日志记录（Dexie v5 新表 `auditLogs`；旁路追加、不参与裁决、纯本机）
 * @see docs/adr/2026-11-10-audit-log-bypass-log.md（决策 1 / §2.1 形状）
 */
export interface AuditLogRecord {
    /** 自增主键 = 插入序（同毫秒亦有稳定序；不拿业务时间戳排序） */
    seq?: number
    userId: string
    /** 首版只 `tasks`（`R-8`） */
    entity: string
    entityId: string
    action: AuditAction
    source: AuditSource
    /** 字段级 diff；非 `update` 类为空数组（`AC7`：墓碑/归档不产字段变更噪声） */
    fields: AuditFieldDiff[]
    /** 写审计时的本机时间（⛔ 不是行的 `updatedAt` —— 远端时间戳会漂） */
    at: string
    truncated?: boolean
    truncatedFields?: string[]
}

/**
 * 各业务表名（用于 upgrade 迁移与到期清理）
 * @description ⛔ 审计表**不进本清单**：本常量与离线进入门（有业务数据才允许离线进入）共用，
 *              加进去会改变离线门语义（审计清库走显式名单追加，见 M4）。
 */
export const BUSINESS_TABLES = [
    'projects',
    'projectPreferences',
    'tags',
    'tagPreferences',
    'tasks',
    'taskCheckItems',
    'taskComments',
    'pomodoros',
    'pomodoroRecords',
    'users',
    'userConfigs'
] as const

/**
 * NaoTodo 本地数据库
 * @description 业务数据全部走 IndexedDB（dexie），与远程 API 完全解耦。
 *              meta 表存放各用户密钥包（salt + iv + wrappedDek），主键 `${userId}:key-bundle`。
 */
export class NaoTodoLocalDatabase extends Dexie {
    projects!: Table<ProjectRecord, string>
    projectPreferences!: Table<ProjectPreferenceRecord, string>
    tags!: Table<TagRecord, string>
    tagPreferences!: Table<TagPreferenceRecord, string>
    tasks!: Table<TaskRecord, string>
    taskCheckItems!: Table<TaskCheckItemRecord, string>
    taskComments!: Table<TaskCommentRecord, string>
    pomodoros!: Table<PomodoroRecord, string>
    pomodoroRecords!: Table<PomodoroRecordItem, string>
    users!: Table<UserRecord, string>
    userConfigs!: Table<UserConfigRecord, string>
    meta!: Table<MetaRecord, string>
    deletionSchedules!: Table<DeletionScheduleRecord, string>
    syncQueue!: Table<SyncQueueRecord, string>
    syncCursor!: Table<SyncCursorRecord, string>
    auditLogs!: Table<AuditLogRecord, number>

    constructor() {
        super('nao-todo-desktop')
        this.version(1).stores({
            projects: '&id, deletedAt, archivedAt',
            projectPreferences: '&id, projectId',
            tags: '&id, deletedAt',
            tagPreferences: '&id, tagId',
            tasks: '&id, parentTaskId, projectId, state, startAt, endAt, archivedAt, starMarkAt, givenUpAt, remindAt, deletedAt',
            taskCheckItems: '&id, taskId',
            taskComments: '&id, taskId',
            pomodoros: '&id, archivedAt, deletedAt',
            pomodoroRecords: '&id, sessionId, pomodoroId, taskId, startAt, endAt',
            users: '&id',
            userConfigs: '&id',
            meta: '&id'
        })
        // v2：全表增加 userId 字段与索引，实现多用户数据隔离
        this.version(2)
            .stores({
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
                meta: '&id'
            })
            .upgrade(async (tx) => {
                // 旧数据"缺失才补"：已有 userId 的记录不动，缺失的补当前登录用户（无会话则空串占位）
                const userId = resolveUserIdFromStoredJwt() ?? ''
                for (const tableName of BUSINESS_TABLES) {
                    await tx
                        .table(tableName)
                        .toCollection()
                        .modify((rec: Record<string, unknown>) => {
                            if (rec.userId === undefined) rec.userId = userId
                        })
                }
            })
        // v3：新增删除调度表（注销反悔期到期自动清理本地数据）
        this.version(3).stores({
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
            deletionSchedules: '&id'
        })
        // v4：新增同步元数据表（脏实体队列 + 拉取游标，多用户按 userId 隔离，见 data-sync-plan.md §3）
        this.version(4).stores({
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
            syncCursor: '&id, userId'
        })
        // v5：新增变更审计日志表（A 档 / Issue #346）
        // · **只增表 ⇒ 空升级**（无数据搬迁，⛔ 不写 `.upgrade()`；同一版本重复 open 天然幂等）
        // · 既有 15 表 stores 逐字不改 ⇒ 老库升级后业务表零变化
        // · 索引：`++seq`（插入序 / keyset 分页）· `userId`（清库 + 每用户计数）·
        //   `[userId+entity+entityId]`（按实体取最近 N 条：复合键相同 ⇒ 迭代序退化为 seq 序）·
        //   `[userId+at]`（M4 的 90 天 / 条数淘汰预留：淘汰必须按时间而非插入序）
        // · 版本 +1 ⇒ 回滚不是「库打不开」的硬故障（dexie@4.4.5 静默适配，实测见 t697-ac5）
        this.version(5).stores({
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
        })
        // v6：任务列表索引下推（Issue #376）
        // · `tasks` 新增复合索引 `[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]`
        //   —— 默认组合（未删/未归档/未放弃/顶层）一次等值查询取候选，`limit` 才真正生效。
        // · 同一 `versionchange` 事务内把索引字段归一为 `''`（null/undefined 不是 IDB 合法键 ⇒
        //   不归一则这些行不进索引 ⇒ 列表缺行）；`givenUpAt` 按 `isGivenUpBy` 口径（非法日期 = 未放弃）。
        // · 其余 15 表 stores 逐字不改 ⇒ 老库升级后业务表零变化。
        this.version(6)
            .stores({
                projects: '&id, userId, deletedAt, archivedAt',
                projectPreferences: '&id, userId, projectId',
                tags: '&id, userId, deletedAt',
                tagPreferences: '&id, userId, tagId',
                tasks: '&id, userId, parentTaskId, projectId, state, startAt, endAt, archivedAt, starMarkAt, givenUpAt, remindAt, deletedAt, [userId+parentTaskId+deletedAt+archivedAt+givenUpAt]',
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
            })
            .upgrade(async (tx) => {
                await tx
                    .table('tasks')
                    .toCollection()
                    .modify((record: Record<string, unknown>) => {
                        // 只有空键会从索引消失；非字符串（如 Date）是合法 IDB 键 ⇒ 原样保留。
                        for (const key of ['parentTaskId', 'deletedAt', 'archivedAt']) {
                            if (record[key] === null || record[key] === undefined) record[key] = ''
                        }
                        const givenUpAt = record.givenUpAt
                        if (typeof givenUpAt !== 'string' || !isGivenUpBy(givenUpAt))
                            record.givenUpAt = ''
                    })
            })
    }
}

/**
 * 本地数据库单例
 */
export const localDatabase = new NaoTodoLocalDatabase()