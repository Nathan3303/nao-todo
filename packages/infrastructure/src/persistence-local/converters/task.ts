import {
    isGivenUpBy,
    TaskCheckItemEntity,
    TaskCommentEntity,
    TaskEntity
} from '@nao-todo/domain-task'
import { cryptoService } from '../crypto/crypto-service'
import { logStructured, STRUCTURED_LOG_EVENTS } from '../../observability/structured-log'
import type { TaskCheckItemRecord, TaskCommentRecord, TaskRecord } from '../db/local-database'

/**
 * 记录层戳字段**非字符串坏值**归一（`#430`）
 * @description 四条索引戳字段只应落 `''` 或合法字符串；服务端 / 旧库可能透传
 *              `number` / `object` / `boolean` / 假字符串（`'   '`、`'null'`、非法日期）。
 *              坏值一律归 `''`（**不抛**：同步/迁移路径抛错会打断用户同步），并走结构化日志留痕。
 *              ⚠️ 告警**每进程每字段一次**（`warnedStampFields`），防脏数据刷屏。
 */
const warnedStampFields = new Set<string>()

/** 值的实际类型（日志文案用；⛔ 不落业务值） */
const describeValueType = (value: unknown): string => {
    if (value === null) return 'null'
    if (Array.isArray(value)) return 'array'
    return typeof value
}

/** 坏值一次性告警（字段名 + 实际类型；同一字段后续坏值不再重复） */
const reportBadStamp = (field: string, value: unknown): void => {
    if (warnedStampFields.has(field)) return
    warnedStampFields.add(field)
    logStructured('warn', STRUCTURED_LOG_EVENTS.TASK_RECORD_STAMP_NORMALIZED, {
        field,
        valueType: describeValueType(value)
    })
}

/** 时间戳字段合法值：非空字符串且可被 `Date.parse`（口径：`''` 或可解析时间串） */
const isParseableStamp = (value: unknown): value is string =>
    typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value))

/**
 * 记录层空戳归一（Issue #376 / v6 索引不变量）
 * @description `null` / `undefined` 不是 IndexedDB 合法键 ⇒ 含空值的行**不会进入**复合索引
 *              `[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]`（列表缺行）。
 *              写入唯一落点 = 本文件 `taskEntityToRecord`（本地写 + pull 共用），空值一律 `''`。
 *              `#430`：非字符串 / 假字符串（空白、非 ISO）⇒ `''` + 一次性告警。
 */
const toRecordStamp = (value: unknown, field: string): string => {
    if (value === null || value === undefined || value === '') return ''
    if (isParseableStamp(value)) return value
    reportBadStamp(field, value)
    return ''
}

/** `parentTaskId` 归一：只要求**非空字符串**（ID 无日期语义；空白串视为坏值） */
const toRecordId = (value: unknown, field: string): string => {
    if (value === null || value === undefined || value === '') return ''
    if (typeof value === 'string' && value.trim().length > 0) return value
    reportBadStamp(field, value)
    return ''
}

/**
 * 记录层 `givenUpAt` 归一（按 `isGivenUpBy` 口径）
 * @description 只有「非空且合法日期」才算已放弃；`null` / `undefined` / `''` / **非法日期** 全部归 `''`。
 *              若保留非法日期，默认视图按 `!isGivenUp` 会保留该行，却因复合索引前缀不匹配而漏行。
 *              `#430`：非字符串 / 非法日期串 ⇒ `''` + 一次性告警（合法 ISO 判定不变）。
 */
const toRecordGivenUpAt = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return ''
    if (isGivenUpBy(value as string)) return value as string
    reportBadStamp('givenUpAt', value)
    return ''
}

/**
 * TaskEntity → TaskRecord
 * @description name/description 明文落库（`plain:` 直通，历史密文可解）；
 *              索引字段（parentTaskId / deletedAt / archivedAt / givenUpAt）在此归一为字符串。
 */
export const taskEntityToRecord = async (
    entity: TaskEntity,
    userId: string
): Promise<TaskRecord> => ({
    id: entity.id,
    userId,
    parentTaskId: toRecordId(entity.parentTaskId, 'parentTaskId'),
    name: await cryptoService.encrypt(entity.name),
    description: await cryptoService.encrypt(entity.description),
    state: entity.state,
    priority: entity.priority,
    startAt: entity.startAt,
    endAt: entity.endAt,
    projectId: entity.projectId,
    tags: [...entity.tags],
    archivedAt: toRecordStamp(entity.archivedAt, 'archivedAt'),
    starMarkAt: entity.starMarkAt,
    givenUpAt: toRecordGivenUpAt(entity.givenUpAt),
    remindAt: entity.remindAt,
    remindRepeat: entity.remindRepeat,
    remindTime: entity.remindTime,
    remindWeekdays: [...entity.remindWeekdays],
    // 领域统计属性（服务端 owned；本地不维护，仅快照透传）
    checkItemCount: entity.checkItemCount,
    commentCount: entity.commentCount,
    subtaskCount: entity.subtaskCount,
    // 组内排序值（服务端 owned；本地不维护，仅快照透传）
    sortId: entity.sortId,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    deletedAt: toRecordStamp(entity.deletedAt, 'deletedAt')
})

/**
 * TaskRecord → TaskEntity（解密敏感字段）
 * @description 空串时间戳归一为 null：远程同步空字段以 "" 落库（deletedAt/archivedAt/starMarkAt/
 *              givenUpAt 惯例一致），读边界统一归一避免下游 === null 严格比较误判。
 *              `parentTaskId` 保持 `''`（既有实体形状，本批不改）。
 */
export const taskRecordToEntity = async (record: TaskRecord): Promise<TaskEntity> =>
    new TaskEntity(
        record.id,
        record.createdAt,
        record.updatedAt,
        record.deletedAt === '' ? null : record.deletedAt,
        record.parentTaskId,
        await cryptoService.decrypt(record.name),
        await cryptoService.decrypt(record.description),
        record.state,
        record.priority,
        record.startAt,
        record.endAt,
        record.projectId,
        record.tags,
        record.archivedAt === '' ? null : record.archivedAt,
        record.starMarkAt === '' ? null : record.starMarkAt,
        record.givenUpAt === '' || record.givenUpAt == null ? null : record.givenUpAt,
        record.remindAt,
        record.remindRepeat,
        record.remindTime,
        record.remindWeekdays,
        // 存量记录无计数字段（旧库）时兜底 0
        record.checkItemCount ?? 0,
        record.commentCount ?? 0,
        record.subtaskCount ?? 0,
        // 存量记录无排序字段（旧库）时兜底 0 = 未设置
        record.sortId ?? 0
    )

/**
 * TaskCheckItemEntity → TaskCheckItemRecord
 */
export const taskCheckItemEntityToRecord = async (
    entity: TaskCheckItemEntity,
    userId: string
): Promise<TaskCheckItemRecord> => ({
    id: entity.id,
    userId,
    taskId: entity.taskId,
    name: await cryptoService.encrypt(entity.name),
    isDone: entity.isDone,
    sortId: entity.sortId,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    deletedAt: entity.deletedAt
})

/**
 * TaskCheckItemRecord → TaskCheckItemEntity（解密敏感字段）
 */
export const taskCheckItemRecordToEntity = async (
    record: TaskCheckItemRecord
): Promise<TaskCheckItemEntity> =>
    new TaskCheckItemEntity(
        record.id,
        record.createdAt,
        record.updatedAt,
        record.deletedAt,
        record.taskId,
        await cryptoService.decrypt(record.name),
        record.isDone,
        record.sortId
    )

/**
 * TaskCommentEntity → TaskCommentRecord
 * @description content/nickname/avatar 敏感字段加密存储，attachments 为明文 string[]；
 *              `attachments` 允许 `null`（服务端可返 `null`，DEF-132 同族）⇒ 归为空数组后再展开。
 */
export const taskCommentEntityToRecord = async (
    entity: TaskCommentEntity,
    userId: string
): Promise<TaskCommentRecord> => ({
    id: entity.id,
    userId,
    taskId: entity.taskId,
    content: await cryptoService.encrypt(entity.content),
    attachments: [...(entity.attachments ?? [])],
    isTopUp: entity.isTopUp,
    avatar: await cryptoService.encrypt(entity.avatar),
    nickname: await cryptoService.encrypt(entity.nickname),
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
    deletedAt: entity.deletedAt
})

/**
 * TaskCommentRecord → TaskCommentEntity（解密敏感字段）
 */
export const taskCommentRecordToEntity = async (
    record: TaskCommentRecord
): Promise<TaskCommentEntity> =>
    new TaskCommentEntity(
        record.id,
        record.createdAt,
        record.updatedAt,
        record.deletedAt,
        record.taskId,
        await cryptoService.decrypt(record.content),
        record.attachments,
        record.isTopUp,
        await cryptoService.decrypt(record.avatar),
        await cryptoService.decrypt(record.nickname)
    )