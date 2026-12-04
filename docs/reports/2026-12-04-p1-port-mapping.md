# T832 · P1 收口：27 处逐文件去向表 + 端口设计

- 状态：**已落地（P1 全部三段合并前留痕；2026-12-04）** —— 提交 1 `5d9815c2`、提交 2 `decb8387`、提交 3（本文档终态回写）
- 日期：2026-12-04 · Owner：arch-designer（`T832`）· 上游：`T821` 评审 `docs/reports/2026-12-04-ddd-convergence-review.md` · ADR `docs/adr/2026-12-04-ddd-convergence-boundaries.md`
- 基线：P0 守卫 `fdf8bb46`（+ `92ef968f` 的注释掩码），`runtime 27 = web 25 + desktop 2`、`type 2`、`assembly 5`
- 口径：**本表是 P1 的实现依据**；任何一行改走法需先改本表（否则会出现第三套入口）

---

## 〇、结论摘要

| 项                           | 结论                                                                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 端口数量                     | **5 个端口接口 + 2 个实现搬迁 = 7 个模块**（不是 27 个薄壳）：`syncPort` / `sessionPort` / `preferencePort` / `historyPort` / `conflictPort`，外加 `ports/bootstrap.ts`（实现搬迁）、`ports/sync-refresh.ts`（实现搬迁） |
| 组件可直连端口？             | **不可以**（实测：`components/**` 引 `ports/**` ⇒ 守卫红），故 **9 个组件**一律经 `hooks/` 门面或既有 `ux.*`；**非组件**（hooks / views / 根级 `.ts`）可直连端口                                                         |
| `binding.ts`                 | **不拆**，只加 4 个仓储工厂（149 → ~158 行）；**端口不进 binding**（否则变成 40 成员上帝对象 + desktop 必须全实现）                                                                                                      |
| C 组（`use-conflict-ux.ts`） | **P1 内做**，不等 P3a；AC11「判等单实现」留 P3a                                                                                                                                                                          |
| 终态基线                     | `legacy` 条目 **29 → 0**（runtime 27 + type 2 全清）；`legacy.baseline` = `{runtime:0, type:0}`；`files` 34 → 41（新增 7 个端口文件命中）；`assembly.matched` 5 → 12（只展示，不参与判定）                               |

---

## 一、三条硬约束（先读，否则会白跑）

1. **端口必须落在 `apps/web/src/hooks/usecases/ports/**`**（desktop 同路径）。落在 `hooks/ports/` 或 `src/ports/` 都不在 assembly 模式里 ⇒ 直接判「新增越界」。
2. **`components/**` 不得 import 任何 assembly 条目**（含 `ports/**`，含 `import type`）。实测：
    ```text
    - components 引用装配：apps/web/src/components/demo/bad.vue:2 → '@/hooks/usecases/ports/session'（解析为 apps/web/src/hooks/usecases/ports/session）
    ```
    改为经 `hooks/` 门面后同一文件 **OK**。⇒ 本表列 4「组件一律走 hook 门面」不是风格偏好，是守卫硬约束。
3. **M1：`modules` 双向相等**。一个文件全收口 ⇒ **删条目**；只收口一部分（还留别的 infra 模块）⇒ **同批改 `modules`**，否则红。

---

## 二、端口总表（5 个接口 + 2 个搬迁）

> 列义：**加工** = 是否在端口里做 map/filter/默认值/i18n/格式化。PRD NFR 要求「门面为薄转发，禁止数据加工」⇒ 全部标「否」，除 3 处「组合查询」例外（见备注）。
> 端口文件放在 `apps/web/src/hooks/usecases/ports/*.ts`，desktop 同路径；**desktop 侧能复用的写一行 `export * from '@nao-todo/webapp/src/hooks/usecases/ports/x'`**（既有 `@nao-todo/webapp/src/hooks/...` 复用先例，见 `apps/desktop/src/renderer/src/hooks/index.ts`）。

### 2.1 `ports/sync.ts` → `syncPort`（同步 / 镜像运行态）

```ts
import type {
    SyncRunResult,
    SyncStatusState
} from '@nao-todo/infrastructure/src/persistence-sync/sync-status'

export interface SyncPort {
    status(): SyncStatusState
    subscribe(listener: () => void): () => void
    /** 门组件按**返回值**判成败（C-10/R4；`syncService.start(): Promise<SyncRunResult>`） */
    start(): Promise<SyncRunResult>
    requestManualSync(): Promise<void>
    /** 全量拉取（桌面「重建本地数据」用；⛔ 与 `start()` 不并发连调 —— 共用串行门会多跑一次全量拉） */
    pullAll(): Promise<SyncRunResult>
    restoreMirrorStatus(): Promise<void>
    countDirty(userId: string): Promise<number>
    /** 组合查询：内部取 currentUserId + 数表行；不做过滤/加工 */
    mirrorCount(table: MirrorTableName): Promise<number>
    /** 组合查询：syncCursor 或任一表有行（= 原 `hasLocalMirror`） */
    hasMirror(userId: string): Promise<boolean>
    listReminderCandidates(nowMs: number): Promise<ReadonlyArray<ReminderTask>>
    serverTimeOffset(): number
    initSnowflakeEpoch(): Promise<number | null>
}
```

### 2.2 `ports/session.ts` → `sessionPort`（会话 / 凭证 / 加解锁 / 清库）

```ts
export interface SessionPort {
    currentUserId(): string | null
    resolveUserIdFromJwt(): string | null
    readCachedNickname(): string | null
    cacheNickname(nickname: string): void
    /** = localSession.clear() + cryptoService.lock()；⛔ 不含导航 / 广播 / 清 store */
    clearCredentials(): void
    wipeUserData(userId: string): Promise<void>
    hasKeyBundle(userId: string): Promise<boolean>
    unlock(userId: string, password: string): Promise<void>
    changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void>
    lock(): void
    isPlaintextMigrationDone(userId: string): Promise<boolean>
    runPlaintextMigration(userId: string): Promise<void>
    /** 内部保留既有 `import()` 动态加载（不在调用点写动态 import）；**传门内 `userId`**（不是端口内部取） */
    selfHealLegacyCipher(userId: string): Promise<LegacyCipherSelfHealOutcome>
}
```

### 2.3 `ports/preference.ts` → `preferencePort`

```ts
export interface PreferencePort {
    /** 纯转发 `markPreferenceDirty(kind, projectId?, tagId?)`；保留 Promise（调用点仍 `void`） */
    markDirty(kind: PreferenceUnit, projectId?: string, tagId?: string): Promise<void>
}
```

### 2.4 `ports/history.ts` → `historyPort`

```ts
export interface HistoryPort {
    load(entityId: string, beforeSeq?: number, limit?: number): Promise<AuditLogPage>
    prune(userId: string): void // `void pruneAuditLog(uid)` 的转发（内部已吞错）
}
```

### 2.5 `ports/conflict.ts` → `conflictPort`（+ 类型出口）

```ts
export interface ConflictPort {
    list(): Promise<ConflictListResult>
    compare(item: ConflictListItem): Promise<ConflictComparison | null>
    keepServer(item: ConflictListItem): Promise<ConflictResolutionResult>
    retryLocal(item: ConflictListItem): Promise<ConflictResolutionResult>
    canRetry(kind: ConflictKind): boolean
    /** 冲突对象数（distinct `table:entityId`，T346 口径；替组件侧 `conflictObjectCount(items)`） */
    objectCount(items: ReadonlyArray<ConflictListItem>): number
    /** 冲突当前行（供标题解析；= 原 `findConflictEntity` 的 getRecord + recordToEntity） */
    currentEntity(table: string, entityId: string): Promise<Record<string, unknown> | null>
    readonly limit: number // = CONFLICT_JOURNAL_LIMIT
}
export type {
    ConflictComparison,
    ConflictListItem,
    ConflictResolutionResult,
    ConflictFieldDiff,
    ConflictKind
}
```

### 2.6 `ports/bootstrap.ts`（**实现搬迁**，非接口）

- 把 `views/auth/bootstrap-local-data.ts` 的**实现**（`bootstrapLocalData` / `withBootstrapRetry`）移入本文件；原路径改为 **re-export**（调用点零改动：web `routes.ts`、desktop `AppRoot.vue`、`data-plane.ts`）。
- 好处：`deletionService` / `localSession` / `pruneAuditLog` / `logStructured` / `BackfillTriggerTarget` 全部留在 assembly 内，**不再需要为「启动收敛」设计 5 个方法的端口**。

### 2.7 `ports/sync-refresh.ts`（**实现搬迁**，非接口）

- 把 `src/sync-refresh-runtime.ts` 的**实现**移入本文件；原路径 re-export `startSyncRefreshRuntime` / `stopSyncRefreshRuntime` / `isSyncRefreshRuntimeRunning` 与两个类型（`data-plane.ts` 调用点零改动）。
- 好处：`auto-refresh` / `pull-broadcast` / `syncService` / `syncTracker` 这几个**状态机句柄**不必逐个穿到端口接口上（穿出去会把 infra 状态机类型泄漏到 `hooks/` 的公共面）。

### 2.8 组件门面（2 个新文件，非 hook 语义，纯薄转发）

| 文件                                      | 导出                                                                     | 谁用                                               |
| ----------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- |
| `apps/web/src/hooks/session-facade.ts`    | `readCachedNickname()` / `clearCredentials()` / `resolveUserIdFromJwt()` | 组件（aside / profile-updater / settings-signOut） |
| `apps/web/src/hooks/preference-facade.ts` | `markPreferenceDirty(kind)`                                              | 组件（use-reminder-settings）                      |

> 为什么不做成 `useXxx()`：组件只是要在事件/计算里调一个函数，包成 hook 反而多一层响应式语义；`hooks/usecases/binding.ts` 已是「hooks 目录放普通模块」的先例。
>
> **命名与差异说明（2026-12-04 arch D4② 裁定）**：门面用 `clearCredentials()`（与端口同名同义），**不用** `clearSessionCredentials()`
> —— `@/session-end.clearSessionCredentials()` 已被 `AppRoot` / `main` 使用（5 步），改它风险大；门面函数尚不存在，改名成本为零。
> 二者差异：`@/session-end.clearSessionCredentials()` = **5 步**（`revokeOfflineEntry` / `userStore.clearAuthData` /
> `clearCredentials` / `resetTokenRotation` / 广播由调用方）；本门面 `clearCredentials()` = **2 步**
> （`localSession.clear()` + `cryptoService.lock()`）。另 **准增** `resolveUserIdFromJwt()`（#13 第一步就调用它，漏了门面不成立）。
> `wipeLocalDataOnSignOut()` **未纳入门面**：`sign-out-wipe.ts` 无 infra 引用、不需要门面，组件直连该 view 模块不越界；
> 加进门面只会产生「零调用的死出口」（arch 对 `conflictPort` 死接口的判据同源）。

#### 硬约束（2026-12-04 PM 裁定 U2，逐字进 P1 派单）

> **facade 只转发、不做数据加工，且不得成为第二个 binding**——禁止在其中做端差异决策；端差异只能出现在 `binding.ts` 与 `ports/*` 的 impl 里。

可机械判的自查项（P1 自检 + reviewer 抽查）：

- facade 内**不得**出现 `if (isDesktop)` / `window.desktopAPI` / `prefers-*` / 平台分支；
- facade 内**不得**出现 `map` / `filter` / `reduce` / 默认值补齐 / i18n 文案 / `try-catch` 改写错误语义；
- facade 的每个导出函数体 ≤ 3 行，且只由「端口调用 + 直接 return」组成；
- 需要新的端差异 → 改 `binding.ts` 或 `ports/*` impl，⛔ 不得在 facade 里加分支（否则它就成了第三套入口）。

---

## 三、27 处逐文件去向表

> 「modules 变化」列：**删条目** = 该文件已无任何 infra 说明符，必须从 `legacy.entries` 删除（M1/校验 2 双向）。
> 组：A=换既有门面/绑定 · B=需端口或门面 · C=冲突数据面。

| #   | 文件（`apps/web/src/` 除注明）                            | 组    | 走哪个端口 / 门面 + 导出                                                                                                                                                                                                                           | modules 变化                        | 双端                                                         | 同文件跨端口                        |
| --- | --------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------ | ----------------------------------- |
| 1   | `components/sync/sync-status-bar.vue`                     | A     | `ux.limit`（`use-conflict-ux` 增只读字段，值 = `conflictPort.limit`）                                                                                                                                                                              | 删条目                              | web-only                                                     | —                                   |
| 2   | `components/sync/conflict-list.vue`                       | A     | `ux.canRetry(kind)`（`use-conflict-ux` 增方法）                                                                                                                                                                                                    | 删条目                              | web-only（desktop 经 `@/hooks` re-export）                   | —                                   |
| 3   | `components/sync/conflict-dialog.vue`                     | A     | `ux.objectCount`（只读 computed，替 `conflictObjectCount(items)`）                                                                                                                                                                                 | 删条目                              | 同上                                                         | —                                   |
| 4   | `components/sync/conflict-diff.ts`                        | A     | `import type { ConflictFieldDiff, ConflictListItem } from '@/hooks'`                                                                                                                                                                               | **删条目（type）**                  | 同上                                                         | —                                   |
| 5   | `components/sync/conflict-title.ts`                       | A     | `import type { ConflictListItem } from '@/hooks'`                                                                                                                                                                                                  | **删条目（type）**                  | 同上                                                         | —                                   |
| 6   | `hooks/usecases/use-auth-usecase.ts`                      | A     | `binding.createAuthRepository(requester)`                                                                                                                                                                                                          | 删条目                              | **desktop 已有同实现**（binding 双端各一份）                 | —                                   |
| 7   | `hooks/usecases/use-built-in-project-usecase.ts`          | A     | `binding.createBuiltInProjectRepository()`                                                                                                                                                                                                         | 删条目                              | 双端同                                                       | —                                   |
| 8   | `hooks/usecases/use-user-usecase.ts`                      | A+B   | repo 工厂 → `binding.createUserRepository/createUserConfigRepository`；`cacheNickname` → `sessionPort.cacheNickname()`                                                                                                                             | 删条目（单条目覆盖两个模块 ⇒ 双改） | 双端同                                                       | 「仓库工厂 + 端口」两类（唯一一处） |
| 9   | `hooks/use-conflict-ux.ts`                                | **C** | `conflictPort`（list/compare/keepServer/retryLocal/canRetry/limit/currentEntity）+ `sessionPort.currentUserId()`                                                                                                                                   | 删条目                              | 双端同（desktop re-export）                                  | 2 端口                              |
| 10  | `components/app/aside-v2/use-aside.ts`                    | B     | `hooks/session-facade.readCachedNickname()`                                                                                                                                                                                                        | 删条目                              | web-only                                                     | —                                   |
| 11  | `components/settings/profile-updater/index.vue`           | B     | 同上                                                                                                                                                                                                                                               | 删条目                              | web-only                                                     | —                                   |
| 12  | `components/settings/app-setter/use-reminder-settings.ts` | B     | `hooks/preference-facade.markPreferenceDirty()`                                                                                                                                                                                                    | 删条目                              | web-only                                                     | —                                   |
| 13  | `components/settings/use-settings-sign-out.ts`            | B     | `hooks/session-facade.clearCredentials()` + `resolveUserIdFromJwt()`（保持原调用顺序：`revokeOfflineEntry → userStore.clear → 本调用 → onSessionBoundary`）                                                                                        | 删条目                              | web-only                                                     | —                                   |
| 14  | `hooks/use-manual-sync.ts`                                | B     | `syncPort.requestManualSync()`                                                                                                                                                                                                                     | 删条目                              | 双端同                                                       | —                                   |
| 15  | `hooks/use-sync-status.ts`                                | B     | `syncPort.status()` / `.subscribe()`；`SyncStatusState` 类型从端口 re-export                                                                                                                                                                       | 删条目                              | 双端同                                                       | —                                   |
| 16  | `hooks/use-mirror-loaded-count.ts`                        | B     | `syncPort.status()` + `.mirrorCount(table)`（userId 由端口内部取）                                                                                                                                                                                 | 删条目                              | 双端同                                                       | —                                   |
| 17  | `hooks/use-task-history.ts`                               | B     | `historyPort.load(taskId, beforeSeq)`（+ `sessionPort.currentUserId()` 判空）                                                                                                                                                                      | 删条目                              | 双端同                                                       | 2 端口                              |
| 18  | `session-end.ts`（根级）                                  | B     | `sessionPort.clearCredentials()` + `sessionPort.resolveUserIdFromJwt()`                                                                                                                                                                            | 删条目                              | **双端同**（desktop `AppRoot`/`main.ts` 经 `@/session-end`） | —                                   |
| 19  | `sync-refresh-runtime.ts`（根级）                         | B     | **实现移入 `ports/sync-refresh.ts`**，本文件变 re-export                                                                                                                                                                                           | 删条目                              | web-only（desktop 未用）                                     | —                                   |
| 20  | `views/auth/bootstrap-local-data.ts`                      | B     | **实现移入 `ports/bootstrap.ts`**，本文件变 re-export                                                                                                                                                                                              | 删条目                              | 双端同（`AppRoot` 也引）                                     | —                                   |
| 21  | `views/auth/first-pull-gate.ts`                           | B     | `sessionPort.resolveUserIdFromJwt()`                                                                                                                                                                                                               | 删条目                              | web-only                                                     | —                                   |
| 22  | `views/auth/offline-prerequisites.ts`                     | B     | `sessionPort`（jwt / currentUserId）+ `syncPort.hasMirror(userId)`                                                                                                                                                                                 | 删条目                              | web-only                                                     | 2 端口                              |
| 23  | `views/auth/routes.ts`                                    | B     | `sessionPort`（jwt / currentUserId）+ `syncPort.restoreMirrorStatus()`（**时序不变**：早于 `start()`）                                                                                                                                             | 删条目                              | web-only                                                     | 2 端口                              |
| 24  | `views/auth/sign-out-broadcast.ts`                        | B     | `sessionPort.clearCredentials()`（替 `localSession.clear()+cryptoService.lock()` 两行，顺序不变）                                                                                                                                                  | 删条目                              | web-only                                                     | —                                   |
| 25  | `views/auth/sign-out-wipe.ts`                             | B     | `syncPort.countDirty()` / `.start()` + `sessionPort.wipeUserData()`                                                                                                                                                                                | 删条目                              | web-only                                                     | 2 端口                              |
| 26  | `views/index/calendar/calendar-view.ts`                   | B     | `preferencePort.markDirty('userConfig')`                                                                                                                                                                                                           | 删条目                              | web-only                                                     | —                                   |
| 27  | `views/index/index-view.ts`                               | B     | `preferencePort.markDirty('userConfig')` + `syncPort.serverTimeOffset()` + `syncPort.listReminderCandidates(now)`                                                                                                                                  | 删条目                              | web-only                                                     | **3 端口（最多）**                  |
| D1  | `apps/desktop/.../components/initial-sync-gate.vue`       | B     | **抽 `hooks/use-initial-sync-gate.ts`**（desktop）：`syncPort.start()` + `syncPort.status()`；组件只留 UI                                                                                                                                          | 删条目                              | desktop-only                                                 | —                                   |
| D2  | `apps/desktop/.../components/unlock-gate.vue`             | B     | **抽 `hooks/use-unlock-gate.ts`**（desktop）：`sessionPort.{hasKeyBundle,isPlaintextMigrationDone,runPlaintextMigration,unlock,changePassword,clearCredentials,readCachedNickname,selfHealLegacyCipher}` + `syncPort.{initSnowflakeEpoch,pullAll}` | 删条目                              | desktop-only                                                 | 2 端口 + 2 处动态 import 收进端口   |

**计数核对**：web 27 行 = **A 8**（#1–#8；其中 #4/#5 是 **type** 条目、#8 记 A+B）+ **B 18**（#10–#27）+ **C 1**（#9）。按 **runtime** 口径：A 6（#1/#2/#3/#6/#7/#8）+ B 18 + C 1 = **web 25**；加 desktop 2（D1/D2）= **27** ✔（与守卫 `runtime` 分项一致）；type 2 = #4/#5。

---

## 四、`hooks/usecases/binding.ts`：**不拆**

**结论**：保持单文件，只加 4 个仓储工厂（`createAuthRepository` / `createUserRepository` / `createUserConfigRepository` / `createBuiltInProjectRepository`），149 → ~158 行；**端口不进 binding**。

**不拆的理由**

1. 它现在是 web / desktop 的**唯一用例注入缝**：`UseCaseBinding` 类型被 `apps/desktop/.../hooks/usecases/binding.ts:7` 直接 `import type`；拆文件必然改这个跨 app 类型引用（碰桌面红线面）。
2. 149 行里 ~70 行是 `decorateUseCase`（离线只读闸门 + 归档守卫）——这是**端差异的真源**，拆成两文件只是把同一份端差异分散到两处，评审反而更难。
3. 端口不进 binding 的理由更强：27 处里 25 处是**端运行态能力**，若都挂进 binding，`UseCaseBinding` 会长到 40+ 成员，且 desktop 被迫实现全部端口（实际多数同形，等于复制）。

**边界（写进 P1 派单）**

- binding 只放：**仓储工厂** + **用例装饰**。
- 端口由消费者直接 `import { syncPort } from '@/hooks/usecases/ports/sync'`；**禁止**再经 binding 转一手。
- 若将来端口数量 > 10 或出现「端差异端口」，再评审拆 `binding.ports.ts`（现在不做，避免过度设计）。

---

## 五、C 组（`use-conflict-ux.ts`）与 AC11 的衔接：**P1 内做，不等 P3a**

**建议**：P1 把 `use-conflict-ux` 改为 `conflictPort` + `sessionPort` 消费者（#9），**同批**把 5 个冲突 UI 文件收口（#1–#5），使 `legacy` 的 6 条冲突相关条目一次性清零。AC11（`valuesEqual` / `sameSyncValue` 单实现）**留 P3a**。

**理由**

1. 冲突 UI 只需要「列表 / 对比 / 两个恢复动作 / 能否重试 / 当前行」，**不涉及「谁赢」的判定**；`compareConflict` 内部的 `diffFields` 由 infra 算，P1 只是换入口，语义零变化。
2. 若等 P3a：P3a 要动 `field-merge` 与判等（同步主链路、回归面最大），再叠 6 个 UI 文件的搬迁 ⇒ 一批里同时有「协议判定上移」+「UI 入口重构」，**回滚粒度变差**（出问题分不清是判定错还是入口错）。
3. 衔接点只有一处：`conflictPort.compare()` 返回的 `diffs` 口径将来必须与领域判等同源（`DEF-135` 教训）——这是**替换实现**的一次改动，P1 期间先保持现状，P3a 时在端口 impl 里换掉，UI 不用动。
4. 因此 P3a 的验收要加一句：「`conflictPort` 的 diff 口径与领域 `valuesEqual` 同源（grep 证明只有一处实现）」。

---

## 六、P1 派单必须写明的坑（10 条）

1. 端口落点只能是 `hooks/usecases/ports/**`；`hooks/ports/`、`src/ports/` 直接判越界（assembly 模式不匹配）。
2. **组件不许 import 端口**（实测红），组件走 `hooks/session-facade.ts` / `hooks/preference-facade.ts` / `ux.*` / shared 常量。
3. 建 `ports/**` 文件**不用**改任何 baseline；但**删 legacy 条目要同步 `legacy.baseline`** 到「当时实际数」（终态 `{runtime:0,type:0}`），不是 27。
4. `modules` 双向相等：**部分收口**的文件必须同批改 `modules`；**全收口**才删条目。别只删条目不改 modules（会红）。
5. 端口里**禁止加工**：不 map / 不 filter / 不补默认值 / 不拼 i18n 文案 / 不改错误语义；日志与结构化事件留在端口 impl 内，沿用既有 event 名。
6. 端口实例**不要做成 Vue 响应式**（别在端口里包 `ref`）；响应式唯一来源仍是 `use-sync-status` 的 `subscribe`，否则会出现第二套状态。
7. `sync-refresh-runtime.ts` / `bootstrap-local-data.ts` 的做法是「**实现移入 ports + 原路径 re-export**」，⛔ 不要两份实现、⛔ 不要改调用点路径（`data-plane.ts`、`AppRoot.vue`、`routes.ts` 一行都不动）。
8. 顺序硬约束不许动：`bootstrapLocalData` 早于 `syncService.start()`；`restoreMirrorStatus()` 早于 `start()`；登出 `revokeOfflineEntry → userStore.clear → clearCredentials → onSessionBoundary → broadcast`。端口只是换调用点，不重排。
9. 收口节奏：**每次只改一组**并跑 `LAYER_BOUNDARIES_BASE_REF=origin/main pnpm run guard:layer-boundaries`，确认 runtime 逐格下降；⛔ 不要一次全改完再看总数（出错无法定位）。
    > **实测节奏（2026-12-04 落地）**：`27 → 19`（提交 1：A 组 6 处 + `#19`/`#20` 实现搬迁同批清零）→ `0`（提交 2：B 组 20 处 + C 组整切换同批）。
    > `27 → 21 → 7 → 0` 只是**顺序建议**，唯一硬数是**起点 27 / 终态 0**；中间落点由「代码 + 条目 + baseline 同批」的机械约束决定。
10. desktop 侧：能复用的端口写 **一行 re-export**（`export * from '@nao-todo/webapp/src/hooks/usecases/ports/x'`），只有解锁 / 续期 / 可见性差异才各自实现；`unlock-gate` / `initial-sync-gate` 必须先抽 hook 再接线（它们现在是组件直连）。

---

## 七、终态与守卫口径（**P1 已落地实测** · 2026-12-04）

### 7.1 终态输出

```text
files 12（扫描 291）· assembly 12（web 9 / desktop 3）· type 0（web 0 / desktop 0）· runtime 0（web 0 / desktop 0）
说明：基线比对：origin/main 条目 29 → 当前 0（键 = file::kind；删除允许，新增即红）
说明：assembly：模式 7 条 / 当前命中 12（matched 仅展示，不参与判定）
OK - 边界口径与基线一致（legacy 只减不增）
```

`legacy.entries = []`（29 → 0：runtime 27 + type 2 全清）；`legacy.baseline = {runtime:0, type:0, web:0, desktop:0, typeWeb:0, typeDesktop:0}`。

### 7.2 `files` 的**口径定义**（必读：本表早期写「files 41」是误算，不存在 29 个漏收文件）

> `files` = **有 `@nao-todo/infrastructure` 命中的文件数**（守卫 `counts.files = hits.size`），**不是**扫描文件总数。
> 扫描面单独成项（`scanned`，实测 **291**）。因此终态 `files = assembly 命中 12 + legacy type 0 + legacy runtime 0 = 12`。
> 早期版本写「files 41（扫描 27x）」把**扫描面**与**命中数**混为一谈；`29` 是 P0 基线里的 legacy 条目数（已全部清零），
> 与 `files` 无关 —— 看到 41 与 12 的差不要误判为漏收。

### 7.3 AC4 的 `grep` 复核快照（**命中集合 = assembly 清单**，不是「只剩 2 处」）

```text
$ grep -rln "@nao-todo/infrastructure" apps/web/src apps/desktop/src/renderer/src \
    --include=*.ts --include=*.vue | grep -v __tests__   # 12 文件
apps/desktop/src/renderer/src/AppRoot.vue                    ← assembly: renderer-root
apps/desktop/src/renderer/src/hooks/usecases/binding.ts      ← assembly: port-binding
apps/desktop/src/renderer/src/hooks/use-desktop-session-renewal.ts ← assembly: adapter
apps/web/src/data-plane.ts                                   ← assembly: composition-root
apps/web/src/hooks/usecases/binding.ts                       ← assembly: port-binding
apps/web/src/hooks/usecases/ports/bootstrap.ts               ← assembly: port-impl
apps/web/src/hooks/usecases/ports/conflict.ts                ← assembly: port-impl
apps/web/src/hooks/usecases/ports/history.ts                 ← assembly: port-impl
apps/web/src/hooks/usecases/ports/preference.ts              ← assembly: port-impl
apps/web/src/hooks/usecases/ports/session.ts                 ← assembly: port-impl
apps/web/src/hooks/usecases/ports/sync-refresh.ts            ← assembly: port-impl
apps/web/src/hooks/usecases/ports/sync.ts                    ← assembly: port-impl
```

- 命中 12 = assembly 模式当前命中 12（web 9 / desktop 3）⇒ **`命中集合 ⊆ assembly 清单`成立**（AC4 口径）。
- desktop 侧 7 个端口文件与 2 个门面镜像都是**一行 re-export**（不含 infra 说明符）⇒ 不新增命中。

### 7.4 落地期对本表的 6 处口径修正（实现依据以本节为准）

| #   | 位置                | 原文                                                     | 落地口径                                                                               | 理由                                                                                                                                                                  |
| --- | ------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | §2.1 `syncPort`     | 无 `pullAll`                                             | +`pullAll(): Promise<SyncRunResult>`                                                   | D2「重建本地数据」原用 `import()` 取 `pullAll`；不进端口就只能让 desktop hook 直连 infra（新越界）。与 `start()` 不并发连调（共用串行门）。                           |
| 2   | §2.2 `sessionPort`  | `selfHealLegacyCipher()` / `LegacyCipherHealResult`      | `selfHealLegacyCipher(userId: string)` / `LegacyCipherSelfHealOutcome`                 | 门内必须传 `userId.value`（端口内部取 `currentUserId` 在门内可能为空 ⇒ 重建语义破）；类型名按 infra 实际导出。                                                        |
| 3   | §2.5 `conflictPort` | 7 方法；`retryLocal: …ConflictRetryResult \| null`       | 8 方法（+`objectCount(items)`）；`retryLocal: Promise<ConflictResolutionResult>`       | `#3 ux.objectCount` 需要一个不直连 infra 的计数入口；`ConflictRetryResult` 类型不存在，infra 无 null 分支。                                                           |
| 4   | §2.8 门面导出       | `clearSessionCredentials()` / `wipeLocalDataOnSignOut()` | `clearCredentials()` + `resolveUserIdFromJwt()`；**不纳入** `wipeLocalDataOnSignOut()` | 命名按 arch D4②（与端口同名同义，5 步 vs 2 步在文件头写明）；`#13` 第一步需要 `resolveUserIdFromJwt`；`sign-out-wipe.ts` 无 infra 引用 ⇒ 加进门面只会是零调用死出口。 |
| 5   | §2.8 文件清单       | 仅 web 2 个门面                                          | + desktop 镜像 `hooks/{session,preference}-facade.ts`（各一行 re-export）              | `@/hooks` 别名先于 `@` 命中 ⇒ web 组件里的 `@/hooks/*-facade` 在桌面构建解析到 desktop 目录；缺则 `desktop:build` 直接红（实测 `[vite:load-fallback]`）。             |
| 6   | §七 计数            | `files 41`                                               | `files 12` + 口径定义（见 §7.2）                                                       | 见上：`files` 是**命中数**不是扫描面。                                                                                                                                |

> 另：desktop 两个 gate 抽出的 hook 以**相对路径**（`../hooks/use-*-gate`）被 `.vue` 引用 —— 根 `vite.config.ts` 只配了 `@ → apps/web/src`，测试环境没有桌面 `@/hooks` 别名；相对路径在「桌面构建」与「根 vitest」两边都正确（不影响 `@/hooks/usecases/**` 的既有装配缝语义）。

---

## 八、裁定结果（2026-12-04 PM 已拍板）

| #   | 议题                                                        | 裁定                                                                                                  |
| --- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| U1  | desktop 端口是「一行 re-export web」还是「各自实现」        | **一律 re-export**（能一行就一行），仅 `use-initial-sync-gate` / `use-unlock-gate` 抽 hook 那两处例外 |
| U2  | `hooks/session-facade.ts` / `preference-facade.ts` 是否接受 | **接受**，并附加硬约束：**只转发、不做数据加工、不得成为第二个 binding**（正文见 §2.8）               |
| U3  | `bootstrap` / `sync-refresh` 实现移入 `ports/`              | **可**；「实现移入 + 原路径 re-export」，⛔ 不许两份                                                  |

以上三条 + §六 的 10 条坑，均为 P1 派单的**硬约束**（PM 2026-12-04 逐条采纳）。

---

## 九、范围外（未做）

- 未改源码 / 测试 / 守卫 / baseline / 构建配置；未 commit、未 push。
- 未写任何 P1 实现代码（本文件只给去向与签名）。
- 未跑全仓测试 / 双端构建（QA 正在跑 P0 复验，按 PM 要求让路）。
- 未覆盖 P2（kernel 抽取）与 P3a（判定上移）的逐文件清单——两者按批次另出。
- 未处理 `views/auth/sign-out-wipe.ts` 的「脏队列护栏」业务逻辑归属（属 UX 编排，本批不动）。

---

## 十、观察项（交接后续批次 · 不属 P1）

- **`AppRoot.vue` 是 assembly 里唯一的 `.vue`**（`role = renderer-root`），当前只剩三处接线：
  `bootstrapLocalData` / `withBootstrapRetry`（启动收敛）、`resolveUserIdFromStoredJwt`（会话）、
  `startSyncRefreshRuntime` / `stopSyncRefreshRuntime`（刷新运行态）与 `syncTracker.setDirtyListener`
  （回传监听）。若 **P2（内核抽取）/ P3a（判定上移）继续往根组件上加接线**，建议拆出
  `AppRoot.composition.ts`（纯 TS 装配面，保持 `AppRoot.vue` 只做渲染与门编排），并同步把该文件
  登记进 `scripts/layer-boundaries.json` 的 `assembly` 段（新增装配口须走 PR 评审）。
- **`desktop` 门面镜像的长期形态**：现为 2 个一行 re-export；若 desktop 侧未来出现真实端差异，
  按 U1 只改镜像文件，⛔ 不回改 web 侧门面（否则出现第三套入口）。