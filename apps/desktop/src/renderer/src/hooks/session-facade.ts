/**
 * 会话能力门面（421 P1 · desktop 侧门面）
 *
 * @description **一行 re-export**（U1 裁定：能一行就一行，实现只有 web 一份）；导出：readCachedNickname / clearCredentials / resolveUserIdFromJwt。
 *              组件（web 侧源码经 `@` 别名在桌面端复用）解析 `@/hooks/*-facade` 时命中本文件。
 *              ⛔ 不在门面加平台分支 —— 端差异只许改 `binding.ts` 或端口 impl。
 */
export * from '@nao-todo/webapp/src/hooks/session-facade'