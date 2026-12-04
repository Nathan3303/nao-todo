/**
 * 会话能力门面（421 P1）—— **仅供 `components/**` 消费**（非组件请直连 `hooks/usecases/ports/session`）
 *
 * @description 只转发、**不做数据加工**，且**不得成为第二个 binding**：
 *              无平台分支（无桌面/浏览器判定）、无列表加工、无默认值补齐、
 *              无 i18n 文案、无 `try-catch` 改写错误语义；每个导出函数体 = 「端口调用 + return」。
 *              需要新的端差异 ⇒ 改 `binding.ts` 或 `ports/*` 的 impl，⛔ 不在此加分支。
 *              （为什么不做成 `useXxx()`：组件只是在事件/计算里调一个函数，包成 hook 反而多一层
 *              响应式语义；`hooks/usecases/binding.ts` 已是「hooks 目录放普通模块」的先例。）
 *
 *              ⚠️ **命名区分**（arch D4②）：`@/session-end.clearSessionCredentials()` = **5 步**
 *              （`revokeOfflineEntry` / `userStore.clearAuthData` / `clearCredentials` /
 *              `resetTokenRotation` / 广播由调用方）；本文件 `clearCredentials()` = **2 步**
 *              （`localSession.clear()` + `cryptoService.lock()`）。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.8
 */
import { sessionPort } from '@/hooks/usecases/ports/session'

/** 离线身份缓存里的昵称（只读展示用；⛔ 不得用于鉴权） */
export const readCachedNickname = (): string | null => sessionPort.readCachedNickname()

/** 清会话 + 锁内存 DEK（**2 步**；导航/广播/清 store 仍由调用方按原顺序执行） */
export const clearCredentials = (): void => sessionPort.clearCredentials()

/** 从已保存 JWT 解析用户 ID（无 JWT / 解析失败 ⇒ null） */
export const resolveUserIdFromJwt = (): string | null => sessionPort.resolveUserIdFromJwt()