/**
 * 本地数据启动收敛点（421 P1 · 实现已移入 `hooks/usecases/ports/bootstrap.ts`）
 *
 * @description 本文件**只做 re-export**（web `routes.ts` / `data-plane.ts`、desktop `AppRoot.vue`
 *              调用点零改动）。⛔ 不得在此新增实现 —— 实现只有一处（`ports/bootstrap.ts`）。
 */
export { bootstrapLocalData, withBootstrapRetry } from '@/hooks/usecases/ports/bootstrap'