/**
 * 偏好回传门面（421 P1）—— **仅供 `components/**` 消费**（非组件请直连 `hooks/usecases/ports/preference`）
 *
 * @description 只转发、**不做数据加工**，且**不得成为第二个 binding**：无平台分支、无 `map/filter/reduce`、
 *              无默认值补齐、无 i18n、无 `try-catch` 改写错误语义；函数体 = 「端口调用 + return」。
 *              需要新的端差异 ⇒ 改 `binding.ts` 或 `ports/*` 的 impl，⛔ 不在此加分支。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.8
 */
import type { PreferenceUnit } from '@/hooks/usecases/ports/preference'
import { preferencePort } from '@/hooks/usecases/ports/preference'

/** 标记偏好脏（入偏好队列，整快照回传；fire-and-forget ⇒ 调用点仍 `void`） */
export const markPreferenceDirty = (kind: PreferenceUnit): Promise<void> =>
    preferencePort.markDirty(kind)