/**
 * 墓碑谓词（B5 · 纯业务规则 · 唯一来源）
 *
 * @description `deletedAt` 有值 ⇒ 墓碑。**只上移谓词**；「墓碑在同步链路的优先级分支」
 *              （整行裁决 / 不进合并域 / 不复活）留 infrastructure。
 *              纯函数：无 IO / 无日志 / 无 `Date.now()` / 零 infrastructure import。
 *
 * @see docs/reports/2026-12-04-p3a-sync-policy-spec.md §一 B5
 */

/** 可空时间戳字段是否表示「不存在」（`null` | `''` | `undefined`） */
export const isAbsentStamp = (value: unknown): boolean =>
    value === null || value === '' || value === undefined

/** 实体是否已被软删（墓碑） */
export const isTombstoned = (entity: { deletedAt?: string | null }): boolean =>
    !isAbsentStamp(entity.deletedAt)