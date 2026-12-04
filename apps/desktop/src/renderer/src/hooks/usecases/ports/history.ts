/**
 * 变更历史（审计日志）端口（421 P1 · desktop 侧端口）
 *
 * @description **一行 re-export**（U1 裁定：能一行就一行，实现只有 web 一份）。
 *              出现桌面端差异时只改本文件（⛔ 不在 facade / hook 里加平台分支）。
 */
export * from '@nao-todo/webapp/src/hooks/usecases/ports/history'