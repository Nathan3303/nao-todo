/**
 * `@nao-todo/kernel` 唯一入口（AC6 清单制）
 * @description 只放领域中立的内核：分页元数据 / `Go` 结果类型 / 可空类型 / 任务查询契约 /
 *              列可见性契约 + 默认值 / 去副作用的 JSON 对象值对象。
 *              ⛔ 禁深路径导入（只许 `@nao-todo/kernel`）；零 workspace 依赖、零运行时依赖。
 *              ⚠️ `TaskColumnOptions` / `defaultColumns` 是 **domain/infra 共享契约，不是 UI 偏好**
 *              （12/14 消费方在 `packages/domain-*` / `packages/infrastructure`）⇒ ⛔ 不要再提议「搬去 presentation」。
 */
export type * from './pagination'
export type * from './golang'
export type * from './nullable'
export type * from './task-query'
export * from './task-preferences'
export { JsonStringValueObject } from './json-object'
export * from './values-equal'