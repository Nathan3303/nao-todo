# T821 · DDD 业务收敛（边界止漏 / 内核抽取 / 判定归位）架构评审

- 状态：**有条件可行**（口径可执行、分批顺序成立；8 项待 PM 拍板，见 §七）
- 日期：2026-12-04 · Owner：arch-designer（`T821`）· Issue **#421**
- 输入：`docs/prds/2026-12-04-ddd-convergence.md`（9 模块 / AC1–AC10，未提交）· 本仓实测（2026-12-04，命令见各表脚注）
- 产物：本报告 + `docs/adr/2026-12-04-ddd-convergence-boundaries.md`（边界口径的结构性决策）
- ⛔ 未改源码 / 测试 / 构建配置；未 commit、未 push；未动 `packages/presentation-react`、`apps/mobile`

**分工**：ADR 只放**结构性决策**（组合根唯一化、内核包边界、判定归属原则、白名单机制形状）；本报告放**逐条结论、基线表、AC 修订、实施顺序**。实施细节（文件清单的维护流程）下沉本报告，不进 ADR。

---

## 〇、结论先行

| #   | 问题                          | 结论                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 展示层直引持久化 = 债还是合规 | **债**（本仓不自创端内分层，`apps/*` 是 presentation 层，不得直连 persistence）。判定规则可机械化：**只有登记在 `layer-boundaries.json` `assembly` 段的「端组合根面」可引 `@nao-todo/infrastructure`**，其余一律红；assembly 条目必须「非渲染模块 + 不被 `components/**` 引用 + 当前确有命中」。                                                                                                                                                                               |
| 2   | P1 三组是否成立               | **不成立（需改）**。按文件重算：**A 机械 6 / B 需端口 18 / C 冲突 1**（web 运行时口径 25）。组 C 缩到 1 个文件（`use-conflict-ux.ts`），**不以 P3a 为前提**：5 个冲突 UI 文件属 A（走既有门面），只有「展示等价与判等同源」这一条与 P3a 相关，且是「单实现」要求而非排序依赖。                                                                                                                                                                                                 |
| 3   | 门面层放哪                    | **两分口径，唯一入口**：① 业务规则 → `domain-*/src/application`（**本批 0 个**，因为 27 处全是端运行态）；② 端运行态能力 → **既有 `hooks/usecases/binding.ts` 扩展成端口**（实现在 `hooks/usecases/ports/**`，web/desktop 各一份）。禁止再开「第二套 usecase 入口」。                                                                                                                                                                                                          |
| 4   | 内核包                        | 新建 `@nao-todo/kernel`（`packages/kernel`），**零 workspace 依赖、可被所有包引、不得反向引任何人**。538 行里**只 183 行够格**（清单见 §四）；`Go<T>` **进**（结果类型约定）、`json-string` **有条件进**（必须去 `console`）、`response.ts` **不进**（HTTP 信封）、`desktop-update` 143 行 **不进**（桌面 IPC）。上限用「清单 + 导出数 ≤20 + 行 ≤220 + 零依赖」四道，**行数单用没有约束力**。                                                                                  |
| 5   | P3a 判定清单                  | **上移 5 条**（标量三方 / 提醒组原子 / 标签集合 / 归档优先 / 墓碑谓词），全部落 `packages/domain-task/src/domain/policies/`；**留 infra 9 条**（整行 LWW、OCC base、伪 stale、忽略字段集、inbox 桶映射、journal 存储、R/L/O 记账、空哨兵归一、恢复动作可用性）。关键事实：`mergeBusinessFields` **只对 `tasks` × `upsert` 生效**（`sync-service.ts:1539-1541`）⇒ 不存在「跨上下文业务包」难题。**前置小修**：`valuesEqual` 与 `sameSyncValue` 是两套等价实现，P3a 前必须收敛。 |
| 6   | P3b 代价                      | **建议不做**。可上移的只有「判定 → 应用计划」的纯计算；事务、base 推进、队列 revision、加密、journal、审计、网络全部留 infra。做的前提 4 条当前只满足 1 条（同包内 3 处调用，非跨包重复）⇒ 不成立。判据见 §六。                                                                                                                                                                                                                                                                |
| 7   | 白名单机制                    | 单文件 `scripts/layer-boundaries.json`，`assembly` / `legacy` 两段 + **条目级**（file + specifier + kind），六道机械校验：新增即红 · 失效即红 · 与 `git show HEAD:` 比条目数 · assembly 不许同时在 legacy · `components/**` 不得引 assembly · 扫 0 文件判失败。可原样扩展到 `domain → shared 深路径` / `kernel 零依赖`。                                                                                                                                                       |
| 8   | owner                         | 6 领域包 + kernel + 27 处收口 = **rd-fe**（`rd-be` 是 Go 后端仓，本批零参与）；守卫/白名单/CI/workspace = **rd-infra**；口径与清单 = **arch**；AC9 变异与计数独立复核 = **qa**。跨 kernel/domain 边界的同一个 PR 必须 arch 过口径。                                                                                                                                                                                                                                            |

**三条会改 PRD 的事实**（PM 已复算确认前两条）

1. `shared` 8,900 行是口径错误：**非测试 11,719 / 含测试 ≈17,880**；内核候选 538 两口径相同。
2. desktop 不是「仅 2 处且均装配」：5 个非测试文件引 infra —— 3 装配 + **2 穿刺**（`initial-sync-gate.vue`、`unlock-gate.vue`）。
3. 538 行内核候选里 **355 行不够格**，`<600 行` 判据会把 IPC 契约、HTTP 信封、UI 键一起搬进新包。

---

## 一、基线复核（可复现）

### 1.1 规模（非测试，`.ts` + `.vue`，排除 `__tests__/` 与 `*.test.ts`）

| 面                        | 行数   | 命令                                                                                                                          |
| ------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `packages/domain-*`       | 6,959  | `find packages/domain-* -type f \( -name '*.ts' -o -name '*.vue' \) ! -path '*__tests__*' ! -name '*.test.ts' \| xargs wc -l` |
| `packages/infrastructure` | 15,512 | 同上（`persistence-sync` 6,762 / `persistence-local` 4,820）                                                                  |
| `apps/web/src`            | 28,553 | 同上                                                                                                                          |
| `apps/desktop/src`        | 4,640  | 同上                                                                                                                          |
| `packages/shared`         | 11,719 | 同上（根级 `entity.ts` 计入；PM 复算一致）                                                                                    |

> 与 PM 的 6,953 / 15,508 差 6 / 4 行，来自 `*.test.ts` 是否落在 `__tests__` 内的边界差，不影响任何结论。

### 1.2 穿刺基线（**AC3 的唯一计数依据**）

口径（三条，缺一不可，机械可判）：

- 扫描根：`apps/web/src/**`、`apps/desktop/src/renderer/src/**`；文件类型 `.ts/.tsx/.vue/.mjs/.js/.mts/.cts`；排除 `__tests__/`、`*.test.ts`、`dist/out/build/coverage`。
- 命中 = 说明符以 `@nao-todo/infrastructure` 开头（**含根桶与 `/src/*` 全部子路径**，不含注释——注释按 `guard-mobile-imports.mjs` 的 `stripComments` 剥离）。
- **`import type` / `export type` / 行内 `{ type X }` 记为「类型依赖」，登记但不计入运行时穿刺**（理由见 §七 D1；`isolatedModules: true` 下未标 `type` 的裸命名导入一律按运行时计，fail-closed）。

统计：web 29 个文件命中 = **2 装配 + 2 类型依赖 + 25 运行时穿刺**；desktop 5 个文件命中 = **3 装配 + 0 类型 + 2 运行时穿刺**。
⇒ **运行时穿刺基线 = 27（web 25 / desktop 2）**；类型依赖 2；装配 5。

#### 表 1 · web（29 文件，逐条）

| #   | 文件（`apps/web/src/`）                                   | 命中符号（简）                                                                    | 归类           | 组  | 建议去向                                                       |
| --- | --------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------- | --- | -------------------------------------------------------------- |
| 1   | `data-plane.ts`                                           | syncService / syncStatus / syncTracker / preference / backfill / legacy-self-heal | 装配：组合根   | —   | 保留（assembly `composition-root`）                            |
| 2   | `hooks/usecases/binding.ts`                               | 9 个 `newLocal*Repository`                                                        | 装配：端口绑定 | —   | 保留（assembly `port-binding`），扩展为唯一端口入口            |
| 3   | `components/sync/conflict-diff.ts`                        | `type ConflictListItem` 等                                                        | 类型依赖       | —   | 不改（`import type` 已合规）；登记为 type 条目                 |
| 4   | `components/sync/conflict-title.ts`                       | `type ConflictListItem`                                                           | 类型依赖       | —   | 同上                                                           |
| 5   | `components/sync/sync-status-bar.vue`                     | `CONFLICT_JOURNAL_LIMIT`                                                          | 穿刺           | A   | 常量移 `packages/shared/constants/sync.ts`（infra 与 UI 共用） |
| 6   | `components/sync/conflict-list.vue`                       | `canRetryLocalConflict` + types                                                   | 穿刺           | A   | 门面增 `ux.canRetry(kind)`（类型仍走 `import type`）           |
| 7   | `components/sync/conflict-dialog.vue`                     | `conflictObjectCount`                                                             | 穿刺           | A   | 门面增 `ux.objectCount`                                        |
| 8   | `hooks/usecases/use-auth-usecase.ts`                      | `useAuthRepository`                                                               | 穿刺           | A   | 移进 `binding`（`createAuthRepository`）                       |
| 9   | `hooks/usecases/use-user-usecase.ts`                      | 2 个 repo 工厂 + `cacheNickname`                                                  | 穿刺           | A+B | repo 工厂 → binding（A）；`cacheNickname` → `sessionPort`（B） |
| 10  | `hooks/usecases/use-built-in-project-usecase.ts`          | `useBuiltInProjectRepository`                                                     | 穿刺           | A   | 移进 `binding`                                                 |
| 11  | `hooks/use-conflict-ux.ts`                                | journal 查询/动作 + `localSession` + registry                                     | 穿刺           | C   | `ports/conflict.ts`（列表/对比/两个恢复动作；**不含判定**）    |
| 12  | `components/app/aside-v2/use-aside.ts`                    | `readCachedNickname`                                                              | 穿刺           | B   | `sessionPort.readCachedNickname()`                             |
| 13  | `components/settings/profile-updater/index.vue`           | `readCachedNickname`                                                              | 穿刺           | B   | 同上                                                           |
| 14  | `components/settings/app-setter/use-reminder-settings.ts` | `markPreferenceDirty`                                                             | 穿刺           | B   | `preferencePort.markDirty()`                                   |
| 15  | `components/settings/use-settings-sign-out.ts`            | `cryptoService` + `localSession`                                                  | 穿刺           | B   | `sessionPort.end()`（清内存 DEK + 会话）                       |
| 16  | `hooks/use-manual-sync.ts`                                | `syncService`                                                                     | 穿刺           | B   | `syncPort.request()`                                           |
| 17  | `hooks/use-sync-status.ts`                                | `syncStatus`                                                                      | 穿刺           | B   | `syncPort.status()`                                            |
| 18  | `hooks/use-mirror-loaded-count.ts`                        | `localDatabase` + `localSession` + `syncStatus`                                   | 穿刺           | B   | `syncPort.mirror()`                                            |
| 19  | `hooks/use-task-history.ts`                               | `localSession` + `loadAudit`                                                      | 穿刺           | B   | `historyPort.load()`                                           |
| 20  | `session-end.ts`                                          | `cryptoService` + `localSession`                                                  | 穿刺           | B   | 调用改走 `sessionPort`；文件自身零 infra import                |
| 21  | `sync-refresh-runtime.ts`                                 | auto-refresh / pull-broadcast / syncService / tracker / session                   | 穿刺           | B   | 合入组合根（`data-plane` 内部），或仅保留纯编排                |
| 22  | `views/auth/bootstrap-local-data.ts`                      | `deletionService` + session + audit prune + backfill                              | 穿刺           | B   | `bootstrapPort`（清理/回填/审计裁剪）                          |
| 23  | `views/auth/first-pull-gate.ts`                           | `resolveUserIdFromStoredJwt`                                                      | 穿刺           | B   | `sessionPort.userId()`                                         |
| 24  | `views/auth/offline-prerequisites.ts`                     | `localDatabase` + `localSession`                                                  | 穿刺           | B   | `syncPort.mirrorReady()` + `sessionPort`                       |
| 25  | `views/auth/routes.ts`                                    | `localSession` + `syncService`                                                    | 穿刺           | B   | `sessionPort` + `syncPort`（路由守卫只读端口）                 |
| 26  | `views/auth/sign-out-broadcast.ts`                        | `cryptoService` + `localSession`                                                  | 穿刺           | B   | `sessionPort.end()`                                            |
| 27  | `views/auth/sign-out-wipe.ts`                             | `deletionService` + `syncService` + `syncTracker`                                 | 穿刺           | B   | `sessionPort.wipe()`                                           |
| 28  | `views/index/calendar/calendar-view.ts`                   | `markPreferenceDirty`                                                             | 穿刺           | B   | `preferencePort.markDirty()`                                   |
| 29  | `views/index/index-view.ts`                               | `markPreferenceDirty` + `getServerTimeOffset` + `listReminderCandidates`          | 穿刺           | B   | `preferencePort` + `syncPort.serverOffset()` + `reminderPort`  |

#### 表 2 · desktop（5 文件，逐条）

| #   | 文件（`apps/desktop/src/renderer/src/`） | 命中符号                                                              | 归类             | 组  | 说明                                                                                                           |
| --- | ---------------------------------------- | --------------------------------------------------------------------- | ---------------- | --- | -------------------------------------------------------------------------------------------------------------- |
| 1   | `AppRoot.vue`                            | session / backfill / preference / sync / tracker                      | 装配：渲染根     | —   | 应用根组件，允许（assembly `renderer-root`）                                                                   |
| 2   | `hooks/usecases/binding.ts`              | 9 个 `newLocal*Repository` + crypto/migration                         | 装配：端口绑定   | —   | 与 web 同权（assembly `port-binding`）                                                                         |
| 3   | `hooks/use-desktop-session-renewal.ts`   | `syncStatus`（仅空闲门）                                              | **装配：适配器** | —   | 纯调度器接线，被 `AppRoot` 唯一引用；`syncStatus` 只读用于「同步在途不续期」⇒ 判**装配**（assembly `adapter`） |
| 4   | `components/initial-sync-gate.vue`       | `syncService`                                                         | **穿刺**         | B   | `syncPort`（门组件只读状态 + 触发首拉）                                                                        |
| 5   | `components/unlock-gate.vue`             | cryptoService / epoch / plaintext-migration / session / profile-cache | **穿刺**         | B   | `sessionPort` + `cryptoPort`（含 2 处动态 `import()`）                                                         |

**计数结论**：运行时穿刺 **27**（web 25 / desktop 2）；类型依赖 **2**；装配 **5**。AC3/AC4 必须按此口径写死（见 §五）。

---

## 二、八问逐答

### Q1 边界方向：债 or 端装配？可机械判定的判定规则

**结论：是债。** 依据：本仓的 `apps/web`、`apps/desktop/renderer` 就是 presentation 层（与 `packages/presentation` 同层，只是「端专属」），而 `packages/presentation` 对 infrastructure 的 import 数是 **0**（实测 grep 无命中）——同一层里两端标准不一致，这只能是历史积累，不能叫架构允许。此外现状已经产生了实际代价：契约变更（如 `fieldBase`、`conflictFields`）要跨 3 层同时改 UI 与 infra；UI 能绕开门面直接写 `syncQueue` 侧信道（`markPreferenceDirty`）。

**判定规则（机械版，四条全满足才算合法装配）**

1. **位置**：文件属于 `assembly` 白名单（`scripts/layer-boundaries.json`），白名单只允许 **7 个条目**（5 个具体文件 + 2 个目录，见 Q7 形状）：
    - `apps/web/src/data-plane.ts`（composition-root）
    - `apps/web/src/hooks/usecases/binding.ts`（port-binding）
    - `apps/web/src/hooks/usecases/ports/**`（port-impl，初始为空）
    - `apps/desktop/src/renderer/src/AppRoot.vue`（renderer-root）
    - `apps/desktop/src/renderer/src/hooks/usecases/binding.ts`（port-binding）
    - `apps/desktop/src/renderer/src/hooks/usecases/ports/**`（port-impl，初始为空）
    - `apps/desktop/src/renderer/src/hooks/use-desktop-session-renewal.ts`（adapter）
2. **形态**：非渲染模块 —— 不得含 `<template>` / `defineComponent`（唯一例外 `AppRoot.vue`，role=`renderer-root`）。
3. **反向引用**：`components/**` 不得 import 任何 assembly 条目（视图可调组合根的命名导出，组件不行）。这条防「门面退化成装配」——上一轮 `nue` 的教训是「声明为门面的东西最后变成第二个实现入口」。
4. **命中真实性**：assembly 条目当前必须确有 infra 命中（目录条目允许 0）；dead 条目报废即红。

> 规则 1 的 7 条为什么不是 9 条：`session-end.ts` / `sync-refresh-runtime.ts` 虽在根级，但它们的职责是「会话终结编排」「刷新运行时编排」，**内部含策略**（清什么、何时停）⇒ 按口径 2/3 不算「组合根」而是「需要门面的调用方」，归 legacy 收口（B 组）。判据写死为一条：**组合根只做「构造 + 调用 + 装配」，不做决策**。

### Q2 P1 分组是否成立

**不成立。** 我把 27 处按「需要什么机制」重算（不按符号数，按文件数；一个文件混两类时标 `A+B`）：

| 组  | 定义                                                 | 文件数 | 清单                                   |
| --- | ---------------------------------------------------- | ------ | -------------------------------------- |
| A   | 换现有门面/绑定，或把常量/类型中立化（零新运行时面） | **6**  | web #5 #6 #7 #8 #9 #10（含 desktop 0） |
| B   | 需新增端口（一个能力一个导出）                       | **20** | web #12–#29（18）+ desktop #4 #5（2）  |
| C   | 冲突数据面门面                                       | **1**  | web #11 `hooks/use-conflict-ux.ts`     |

**为什么不是 PM 的 8 / 9 / 5**：

- PM 的 A「8 处」应是**符号处**，不是文件；`use-user-usecase.ts` 一个文件混了 2 符号 + 2 类，按符号能数出 8，按文件是 6。
- PM 的 B「9 处」只覆盖了「hooks + 半个 views」；`views/auth/*` 的 8 个文件 + `session-end` / `sync-refresh-runtime` 全部落在 B。
- PM 的 C「冲突 UI 5 处」把 `components/sync/*` 的 5 个文件当 C；实测 2 个是**纯类型**（非穿刺）、3 个是**值导入但门面已存在**（`use-conflict-ux` 就在旁边）⇒ 属 A。

**组 C 是否必须以 P3a 为前提：不必须。**

- 门面需要的只有：`listConflicts` / `compareConflict` / `resolveConflictKeepServer` / `resolveConflictRetryLocal` / `latestEntry` 的**读与动作**，全部不涉及「谁赢」的判定。
- 唯一相关项：`conflict-journal.diffFields` 与 `classifyFieldDiff` 的**等价口径**必须与 P3a 后的领域判等同源（`DEF-135` 已踩过一次：判等与展示不一致 ⇒ 两侧都显示「未设置」却标差异）。做法是让展示 diff 走门面里**唯一一个** `equals` 导出，P3a 后把它替换成领域实现（单点替换），而不是等 P3a。
- 因此顺序建议：**A → B → C**，C 可与 P3a 并行；P3a 只需保证「替换 equals 实现」是一次改动。

### Q3 门面层放哪（唯一口径）

**唯一口径（一句话）**：**业务规则进 `packages/domain-*/src/application`；端运行态能力进 `apps/*/src/hooks/usecases/binding.ts` 的端口；两者都不允许出现第二套入口。**

细分判据（机械）：

| 输入                                                                          | 去向                                                                 | 判据（可否机械判）                                                                               |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 只依赖 domain 类型 + 仓储接口，web 与 desktop 语义相同                        | `packages/domain-*/src/application/usecases/**`                      | 是：文件内不得出现 `@nao-todo/infrastructure`、不得出现 `window/document/localStorage`           |
| 依赖本端运行时事实（同步状态、镜像计数、会话缓存、加密/解锁、审计、冲突记录） | `apps/*/src/hooks/usecases/ports/*.ts`（实现）+ `binding.ts`（暴露） | 是：只允许被 `binding.ts` 与 `ports/**` 互相引用；`components/**`/`views/**` 只能经 `@/hooks` 调 |
| 纯展示派生（标签映射、diff 分类、格式化）                                     | `apps/web/src/components/sync/*` 或 `shared/utils/*`                 | 是：不得出现 infra 说明符                                                                        |

**两侧代价**

| 方案                                                  | 代价                                                                                                                                                                                                                      | 结论            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 放 `domain-*/application`                             | 27 处里 25 处是端运行态 ⇒ 需要新造 8–10 个「端口接口」放在领域包（`SyncStatusPort`、`SessionPort`、`JournalPort`…），领域包被基础设施概念污染；且 desktop 与 web 运行态不同（解锁、续期、窗口可见性）⇒ 端口不得不带端分支 | ❌ 本批全部不用 |
| 放 `apps/web/src/hooks/usecases`（既有 binding 扩展） | 需要**新增一个目录** `hooks/usecases/ports/**`（唯一新增面，需 PM 拍板 D2）；desktop 需要镜像同名目录（`@/hooks` 别名已保证解析，见 `electron.vite.config.ts`）                                                           | ✅ 采用         |

> 为什么不是「再建一个 `apps/web/src/hooks/facades/`」：`hooks/usecases/binding.ts` 已经是 web/desktop 的**唯一注入缝**（`UseCaseBinding` 类型被 desktop 直接 import）。再造平行入口 = 第二套入口，正是本任务要消掉的东西。

### Q4 内核抽取

**结论**：新建 **`packages/kernel`，包名 `@nao-todo/kernel`**。

- 为什么不放在 `shared` 子路径：① `shared` 是 `private: true` 的杂物堆，任何「子路径」都会继续被根桶/深路径混引，守卫只能靠白名单续命；② 独立包才能把「零依赖」变成**包级不变量**（`package.json` `dependencies` 为空 + 源码零副作用），子路径只能靠正则。③ 命名不用 `domain-kernel`：现有 `guard:ddd` 以 `packages/domain-*` 为扫描根，把内核叫 domain-* 会被「禁引 shared 根桶」等规则误伤，也会在语义上被误读为第 7 个限界上下文。
- 依赖方向：`kernel → 无`（deps 空、源码禁 `@nao-todo/*`、禁 `console.`/`localStorage`/`Date.now(`/`fetch(`）；**谁都能引它**（domain / infrastructure / presentation / apps），**它不引任何人**。守卫用「零依赖」一条覆盖方向，不需要逐包列举。

**A. 内核清单（逐文件逐导出）**

| 路径（现）                                                      | 行  | 进/不进      | 目标                                                                    | 理由                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------- | --- | ------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types/pagination.ts`                                           | 10  | **进**       | `kernel/types/pagination.ts`                                            | 域中立分页元数据，文件注释已自证「Domain/Application 只依赖此中立类型」；消费者 = 6 领域包 + infra                                                                                                                                                                                                                                                                   |
| `types/golang.ts`（`Go<T>` 全家）                               | 35  | **进**       | `kernel/types/result.ts`                                                | **是结果类型内核**：`Go/GoAsync/GoSuccess/GoFailure/GoLike/WithNull` 是「错误优先返回形状」的唯一约定，被 6 个领域包的仓储接口 / 领域服务 / 实体普遍使用（`grep` 命中 40+ 文件）；零 IO、零业务分支、极稳定。反对意见（「语言层工具不该进业务内核」）成立，但代价是要再开一个 `lib` 包——两个 ≤40 行的小包换不来收益。判据：`≥3 消费者 + 零业务分支 + 零 IO` 三条全过 |
| `types/index.ts` · `NullableString` / `NullableDateString`      | ~8  | **进**       | `kernel/types/core.ts`                                                  | 跨层可空类型，无业务语义                                                                                                                                                                                                                                                                                                                                             |
| `types/index.ts` · `ViewObjectBase`                             | ~7  | **不进**     | `packages/presentation`（或各域 `application/viewobjects` 基类）        | 「视图对象」是应用/展示概念，进内核会把展示概念焊进业务词汇                                                                                                                                                                                                                                                                                                          |
| `types/response.ts`（`ResponseData` / `GetRequestPageOptions`） | 15  | **不进**     | `shared/requester/types.ts`（或 infra 传输层）                          | **是 HTTP 信封**。证据：`Pagination` 被单独抽出正是为了「Domain 不依赖信封」；`ResponseData` 消费者 100% 在 `persistence-go/**`                                                                                                                                                                                                                                      |
| `types/reminder.ts`（`TaskReminderEvent`）                      | 15  | **不进**     | `shared/reminder/types.ts`                                              | 提醒**引擎**事件；消费者 = `shared/reminder` + `presentation/task` + `apps/web`，**domain 消费者 0**                                                                                                                                                                                                                                                                 |
| `types/desktop-update.ts`                                       | 143 | **不进**     | `apps/desktop` 共享类型（或 `shared/types/desktop-update.ts` 原地保留） | 主进程 / preload / 渲染层契约（状态机九态、bridge 方法）；7 个消费者全在 desktop，1 个 web hook 只因「Web 端整块不渲染」而拿类型。与业务内核无关，占候选量 27%                                                                                                                                                                                                       |
| `valueobjects/json-string.ts`                                   | 90  | **有条件进** | `kernel/valueobjects/json-object.ts`                                    | 无业务分支（纯序列化），但有两处不纯：`console.error` 副作用 + 「空对象即错误」的隐式策略。**条件**：① 去掉 `console.error`，改为返回 `Go` 错误由调用方记日志；② 更名（它存的是对象，不是字符串）。不改 ⇒ **不进**                                                                                                                                                   |
| `valueobjects/query-options.ts`                                 | 68  | **不进**     | `shared/requester/query-options.ts`                                     | 是 **URL 查询串序列化**（`encodeURIComponent` + `toString()`），传输层职责。领域服务 `TaskDomain.listTasks` 直接 `listOptions.toString(...)` 是历史耦合 ⇒ 领域改为接收「类型化查询对象」，序列化由 infra 做（小步，P2 内可做）                                                                                                                                       |
| `constants/task.ts` · `GetTasksOptions` / `GetTasksSortOptions` | ~40 | **进**       | `kernel/contracts/task-query.ts`                                        | **属领域语义**：「查哪些任务」（state / priority / includeArchived / relativeDate）是任务上下文的查询契约，消费者 = 6 领域包 + presentation + web + infra（45+ 文件）。无行为 ⇒ 可进内核                                                                                                                                                                             |
| `constants/task.ts` · `TaskColumnOptions` / `defaultColumns`    | ~25 | **不进**     | `packages/presentation/task`（列偏好）                                  | 表头显隐 = 展示偏好，与业务无关                                                                                                                                                                                                                                                                                                                                      |
| `constants/storage-keys.ts`                                     | 26  | **不进**     | 原 `shared/constants` 保留                                              | 设备级 `localStorage` 键，是 web ↔ infrastructure 的**存储契约**（登出清库白名单共用），与业务无关                                                                                                                                                                                                                                                                   |
| `constants/dialog-keys.ts`                                      | 43  | **不进**     | 原 `shared/constants`（或 `packages/presentation`）                     | UI 弹窗 `Symbol` 键，纯展示层                                                                                                                                                                                                                                                                                                                                        |
| `valueobjects/index.ts` / `constants/index.ts`                  | 3   | 不迁         | —                                                                       | 纯 re-export                                                                                                                                                                                                                                                                                                                                                         |

**内核合计 = 183 行 / 约 15 个导出**（pagination 10 + golang 35 + 可空类型 8 + task-query 40 + json-object 90）。538 − 183 = **355 行不够格**。

**「上限怎么写才有约束力」**

单看行数没有约束力（538 < 600 也过；拆文件即绕过）。建议**清单为主、四项为辅**：

1. **清单固定（主）**：`packages/kernel/ALLOWED_EXPORTS.md`（或 JSON）逐条列「文件 + 导出名 + 首个消费者」。新增导出必须在 PR 描述写「≥3 处使用」+ `grep` 计数；守卫只校验清单内导出存在、清单外导出不存在（脚本级，无需 AST）。
2. **导出数 ≤ 20（辅，硬）**：比重更有效——挡「一个文件塞 30 个 type」的软扩张。
3. **行数 ≤ 220（辅，告警）**：取实测 183 × 1.2，作为回归警报，不作设计目标。
4. **零依赖 + 零副作用（辅，硬）**：`packages/kernel/package.json` 的 `dependencies`/`devDependencies` 为空（`peerDependencies` 也不放）；源码正则禁 `@nao-todo/`、`console.`、`localStorage`、`Date.now(`、`fetch(`。

> 若只能留一条 ⇒ 留 ①。②③④ 都可以靠「拆包 / 换写法」绕，只有「导出名清单 + 消费者计数」绕不过去。

### Q5 P3a 判定清单（本任务的核心）

> **状态（2026-12-07）：已落地** —— C1 判等收敛（`ef72ef40`）+ C2 判定上移 / C3 收尾（分支 `refactor/421-p3a` · PR #427）。B1–B5 已落 `packages/domain-task/src/domain/policies/**`（纯函数、零 infra）；`field-merge.ts` 84 行（≤90，判定已搬走）；parity harness 802 条 fixture 新旧逐字相等。

**先纠正一个规模前提**：`mergeBusinessFields` **只对 `tasks` × `upsert` × 有 `fieldBase` 生效**（`sync-service.ts:1539-1541`）；其余 6 表走整行 LWW，没有字段合并。⇒ 字段级判定**天然只属于 task 上下文**，不存在「跨上下文业务包」的结构性难题，也不需要新建第 7 个包。这直接决定 P3a 可以做小、做干净。

#### 上移（5 条，全部落 `packages/domain-task/src/domain/policies/`）

| #   | 判定                                                                                       | 现状位置                                                             | 目标文件                                                                           | 理由                                                                                         |
| --- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| B1  | **标量三方合并**：`R==B ⇒ L`、`L==B ⇒ R`、三者两两不等 ⇒ 冲突；**无基准 ⇒ 保守冲突**       | `field-merge.ts:145-164`（`decideScalar`）                           | `policies/field-merge.ts`                                                          | 纯业务判定（「谁改过」），已零 IO；是字段合并的算法本体                                      |
| B2  | **提醒四字段原子组**（`remindAt/remindRepeat/remindTime/remindWeekdays` 整组裁决，禁混搭） | `field-merge.ts:55-57, 235-260`                                      | `policies/reminder-group.ts`                                                       | 逐字段合并会产出「我的时刻 + 对方的重复规则」这种**非法组合** ⇒ 是任务的业务不变量，不是协议 |
| B3  | **标签集合合并**（并集不丢 / 删除不复活 / 顺序确定性）                                     | `field-merge.ts:174-207`（`decideTags`）                             | `policies/tag-set-merge.ts`                                                        | 「删除不复活」与「我不丢别人新增」是业务语义                                                 |
| B4  | **归档优先**（任一侧非空取非空）                                                           | `field-merge.ts:213-227`（`decideArchivedAt`）                       | `policies/archive-conflict.ts`（project 同形一份）                                 | 归档语义已由 ADR `2026-09-24-project-archive` 定为业务；软状态侧                             |
| B5  | **墓碑谓词**（`deletedAt` 存在性 ⇒ 整行裁决、不进合并域、不得复活）                        | `field-merge.ts:71,111-114` + `sync-service.ts:1519-1522, 1569-1603` | 实体方法 `isTombstoned()`（各上下文，`domain-task` 先行）+ `policies/tombstone.ts` | 上移**只上移谓词**；「墓碑在同步链路的优先级分支」留 infra（见下 P 表）                      |

落点形状要求（保证可单测 + 零依赖）：

- 纯函数 / 无 class、无构造注入（现有 `TaskDomain` 是「带仓储的类」，**不要把判定塞进它**——那会让单测必须造仓储，违 NFR「纯函数可单测」）。
- 输入显式：`{ base, remote, local, fields }`；`fields`（合并域）由 infra 传入（= `entityToPush` 键集 − 忽略集）；领域侧不再自建字段表。
- **不得** import `@nao-todo/infrastructure`：`isAbsentStamp`（`persistence-local/utils`）与 `SYNC_COMPARE_IGNORED_FIELDS` 必须变成领域侧显式入参或领域常量（P3a 的必做功课，否则守卫会红）。

#### 不上移（9 条，留基础设施，理由逐条）

| #   | 判定                                                                   | 位置                                                | 留下的理由                                                             |
| --- | ---------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------- |
| P1  | 整行 LWW（`remoteTs > localTs`，含时区转 UTC ms）                      | `sync-service.ts:1525-1543`                         | **协议 + 时钟**，不是聚合不变量；跨 7 表共享，上移会造出跨上下文业务包 |
| P2  | OCC base 判定（`baseUpdatedAt` vs 服务端 `updated_at`）                | 服务端契约，客户端只解释回执                        | 解释外部契约 ≠ 领域规则                                                |
| P3  | 伪 stale 消噪（载荷 ≡ `serverCurrent`）                                | `sync-normalize.ts:66-76`                           | 传输层降噪，纯协议                                                     |
| P4  | 忽略字段集 / 服务端 owned 计数（`checkItemCount` 等）/ `sortId=0` 语义 | `sync-normalize.ts:22-29`、`field-merge.ts:64-80`   | 字段表 = 同步协议事实（哪些字段谁拥有），与服务端 DTO 一一对应         |
| P5  | 收集箱桶映射（`'inbox'` ↔ `userId`）                                   | `sync-normalize.ts:86-101`                          | 两侧表示差异的归一，属协议                                             |
| P6  | 冲突记账 kinds / 上限 200 / 淘汰次序 / 512 截断 / journal 锁           | `conflict-journal.ts`                               | 存储与观测策略（ADR `2026-11-03` 已定其为明文有界旁路）                |
| P7  | 编辑期 R/L/O 三值记账                                                  | `edit-overwrite.ts:45-65`                           | 输出去向是**审计可见性**，不改聚合状态；纯函数已可测                   |
| P8  | 空哨兵等价                                                             | `sync-compare.ts:20-44` + `sync-normalize.ts:36-54` | 归一化协议（线上 `'none'`/`''` 表示）                                  |
| P9  | 恢复动作可用性（`canRetryLocalConflict` / `RETRY_SNAPSHOT_KINDS`）     | `conflict-journal.ts:326-350`                       | 「这条记录还能否重放」是**技术可恢复性事实**，不是业务规则             |

#### P3a 的前置小修（必须先做，否则上移后会有两套领域等价）

**实测与 PRD「唯一判等口径」不符**：仓库里有两套等价实现，行为不同。

| 实现            | 位置                                       | 空值集合                            | 消费者                                                                                         |
| --------------- | ------------------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `valuesEqual`   | `persistence-sync/sync-compare.ts:33-44`   | `null` / `undefined` / `''` / `[]`  | `field-merge`、`field-base`、`edit-overwrite`、`sync-service`、`conflict-journal`（re-export） |
| `sameSyncValue` | `persistence-sync/sync-normalize.ts:44-54` | 上者 + **`'none'`（大小写不敏感）** | 仅 `syncPayloadMatchesServer`（伪 stale 判等）                                                 |

两者名字近义、语义不同（业务值 vs 线上哨兵），且 `sync-normalize` 的注释自称「唯一口径」。建议：**改名为 `sameWireValue`** 并在文件头写明「只用于线上哨兵比较；业务值一律 `valuesEqual`」，或统一到 `valuesEqual` + 在边界（`resToEntity`）把 `'none'` 归一为 `null`。**推荐后者**（更彻底），但需先证 `resToEntity` 已覆盖 `'none'`——当前 `persistence-go/task/converters.ts:60,89` 仍在制造 `'none'`，属**前置验证项**，验证不过就走改名方案。守卫侧加一条：`valuesEqual` 只允许一个导出点（`grep` 计数）。

### Q6 P3b 代价评估（只评估）

**边界（上移什么 / 留什么）**

| 层                                             | 内容                                                                                                                                                                                                           | 归属                                                         |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 判定（who wins / field equals / group atomic） | `mergeBusinessFields` 及 B1–B5                                                                                                                                                                                 | **P3a 已上移**（纯函数）                                     |
| 应用计划（plan）                               | 「哪些字段写成什么」+「队列 fieldBase 是否退役」+「是否出队」                                                                                                                                                  | 可上移候选（`applyMergePlan` 纯函数，输出行快照 + 队列指令） |
| 执行（apply）                                  | Dexie `rw` 事务边界、表句柄、`revision` 复核（AC12）、加解密 `plain:`、base 推进（`syncedServerUpdatedAt`）、`removeQueued`、journal 追加与锁、audit 旁路、网络回执/重试/退避、pull 游标/mirror 状态、时钟校准 | **必须留 infra**                                             |

**风险**

1. **半落库**：判定上移后，若 plan 与事务之间被插入异步（鉴权、解密、`revision` 复核），就出现「计划已算、行未写、base 已进」的窗口——现有 2294 行 `sync-service` 的守卫（AC3/AC12）全建在「同事务内复核」上，上移会把它们打散。
2. **领域被队列语义污染**：plan 必须表达 `fieldBase` 退役、`revision`、出队，这些是基础设施概念，进领域包等于把 `syncQueue` 的模型搬进 DDD 层。
3. **调用点分散**：pull 两支 + push `stale` + 回执写回 + 伪 stale 共 4 处入口（实测），漏一处 = 双实现（比现状更糟）。
4. **验证成本**：行为零变化的证据要重跑 6 组不变量 + 变异，且需要 parity harness（旧 vs 新逐字对比）。

**建议顺序**：P3a（判定）→ 观察一个迭代（0 回归 + 冲突面板无异常）→ 若确需，P3b 只做 `applyMergePlan(plan)` 的**纯函数化**（仍由 infra 执行），不上移执行。

**做 / 不做判据（满足 ≥2 条才值得做）**

1. 出现**第二种持久化后端**或第二条同步通道（plan 可复用，收益真实）；
2. 同一判定在**跨包**重复 ≥3 处（现状：3 个调用点，但全在同一 infra 文件内 ⇒ 只满足「重复」不满足「跨包」）；
3. 组织需求：领域团队要独立演进合并规则且不允许动 infra；
4. 已有 parity harness（旧实现 vs 新实现对现有用例集逐字相等）。

**当前结论：不做**（4 条只沾第 2 条且不跨包）。

### Q7 守卫白名单机制（只减不增 + 机械验证）

**文件形状**（单文件多规则，避免「五个守卫各自记一份白名单」）

```text
scripts/layer-boundaries.json
{
  "schema": 1,
  "rules": {
    "presentation-no-persistence": {
      "roots": ["apps/web/src", "apps/desktop/src/renderer/src"],
      "forbidden": ["@nao-todo/infrastructure"],
      "typeOnly": "record",                       // record = 登记不计（见 D1）
      "assembly": [
        { "path": "apps/web/src/data-plane.ts", "role": "composition-root" },
        { "path": "apps/web/src/hooks/usecases/binding.ts", "role": "port-binding" },
        { "dir":  "apps/web/src/hooks/usecases/ports", "role": "port-impl" },
        { "path": "apps/desktop/src/renderer/src/AppRoot.vue", "role": "renderer-root" },
        { "path": "apps/desktop/src/renderer/src/hooks/usecases/binding.ts", "role": "port-binding" },
        { "dir":  "apps/desktop/src/renderer/src/hooks/usecases/ports", "role": "port-impl" },
        { "path": "apps/desktop/src/renderer/src/hooks/use-desktop-session-renewal.ts", "role": "adapter" }
      ],
      "legacy": [
        { "file": "apps/web/src/views/auth/routes.ts",
          "specifier": "@nao-todo/infrastructure/src/persistence-sync/sync-service",
          "group": "B", "target": "syncPort", "task": "T821" },
        { "file": "apps/web/src/components/sync/conflict-title.ts",
          "specifier": "@nao-todo/infrastructure/src/persistence-sync/conflict-journal",
          "kind": "type", "group": "-", "target": "登记不计" }
      ]
    },
    "domain-no-infrastructure": { "roots": ["packages/domain-*"], "forbidden": ["@nao-todo/infrastructure", "@nao-todo/presentation"], "assembly": [], "legacy": [] },
    "kernel-zero-deps":        { "roots": ["packages/kernel"], "forbidden": ["@nao-todo/"], "assembly": [], "legacy": [] }
  }
}
```

**校验逻辑要点（六道，全部可机械判）**

1. **新增即红**：`实际命中集合 O − assembly − legacy ≠ ∅` ⇒ exit 1，逐条打印 `file:line: specifier`。
2. **失效即红**：`legacy − O ≠ ∅` ⇒ exit 1（条目已无命中却还在）。这是「只减不增」的**主要**机制——过期条目不清就红，倒逼每个 PR 清账。
3. **只减不增（跨提交）**：`|legacy| ≤ |legacy@HEAD|`，用 `git show HEAD:scripts/layer-boundaries.json` 取基线；**不信任文件里的 `baseline` 数字**（改数字就能绕过）。基线数字只用于告警文案。
4. **assembly 不许吞**：同一 `(file, specifier)` 不得既在 assembly 又在 legacy；assembly 条目必须当前有命中（目录条目除外）；assembly 只允许 `role` 枚举内的值。
5. **反向引用**：`components/**` 不得 import 任一 assembly 条目（静态 import 图 + `@/` 别名解析；桌面按 `renderer/src` 前缀）。这条把「组合根」从命名约定变成结构事实。
6. **空转判失败**：扫描根不存在、扫到 0 文件 ⇒ exit 1（照抄 `guard-mobile-imports.mjs` 的既有做法）。另：剥离注释后再匹配（复用同一 `stripComments`），避免注释示例误报；`import type` / `export type` / `{ type X }` 单独归类。

**能否扩展到其它边界：能，同一文件加 rule 即可。**

| 目标边界                                      | 规则                                                                                                                                                                                      | 基线                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `domain → infrastructure/presentation`（AC5） | `domain-no-infrastructure`                                                                                                                                                                | **0 条**（实测真实引用 0，2 处为注释死导入）⇒ 白名单为空，新增即红，无需过渡 |
| `domain → shared 深路径`（P2 后收窄）         | `domain-no-shared-deep`：`forbidden: ["@nao-todo/shared"]`（含深路径），`assembly` 里**逐条**列现存 specifier（`shared/types`、`shared/valueobjects/query-options`、`shared/constants`…） | 现存条目数（约 5 类 specifier）；随 P2 迁移逐条删除，P2 完成后为 0           |
| `kernel` 纯净                                 | `kernel-zero-deps`（含源码副作用正则）                                                                                                                                                    | 0 条                                                                         |
| 领域包不得引展示组件                          | 并入 `domain-no-infrastructure` 的 forbidden（替换现有 `guard:ddd` 的第 2 条）                                                                                                            | 0 条                                                                         |

> 实施建议：把现有 `guard:domain-isolation.mjs` 的 3 条**并入**新脚本（同一 `layer-boundaries.json`），保留 `pnpm run guard:ddd` 作为别名 —— 否则会同时存在两套「领域隔离」判定，正是本任务要消的病。

### Q8 owner 划分

| 资产                                                                       | Owner         | 说明                                                                                                                      |
| -------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `packages/kernel`（新建包 + 内容迁移 + ALLOWED_EXPORTS）                   | **rd-fe**     | 口径由 arch 给（本报告 §四 Q4）；新增导出必须 arch 点头                                                                   |
| `packages/domain-task`（P3a 5 条判定 + 实体谓词）                          | **rd-fe**     | 单包 owner；P3a 是纯函数搬迁 + 用例，不改行为                                                                             |
| `packages/domain-{project,tag,pomodoro,identity,built-in-project}`         | **rd-fe**     | 本批只做「去 shared 深路径 + 归档谓词复用」，不动业务                                                                     |
| web/desktop 端收口（27 处 + ports + binding 扩展）                         | **rd-fe**     | 双端 `@/hooks` 别名机制不得改（PRD 已写明）                                                                               |
| `scripts/layer-boundaries.json` + 守卫脚本 + CI + workspace/`package.json` | **rd-infra**  | 判定口径由 arch 给；rd-infra **不自验**自己的守卫（AC9 由 qa 独立跑）                                                     |
| 穿刺计数独立复核 / 变异自证 / 全仓门禁                                     | **qa**        | 用 §一 表 1/表 2 作唯一计数依据                                                                                           |
| 冲突面板视觉/文案（若 C 组碰文案）                                         | uiux-designer | 本批不加行为 ⇒ 仅在改动可见文案时参与                                                                                     |
| **rd-be**                                                                  | **不参与**    | `rd-be` 是 Go 后端仓（`nao-todo-server`）的角色；本仓后端零改动（同步协议不动）⇒ 仅在 P3a 若触及 OCC 语义时做**只读核对** |

**跨包改动评审规则**

1. 同一 PR 同时改 `packages/kernel` 与任一 `packages/domain-*` ⇒ **arch 必须过口径**（内核边界是我定的，不能由实现方顺手扩）。
2. 改 `packages/infrastructure/src/persistence-sync/**`（P3a 的调用点接线）⇒ rd-fe 实现 + **qa 回归**（该目录是同步主链路，历史 defect 密度最高）+ rd-infra 复核「守卫未被削弱」。
3. 任何新增 `assembly` 条目 / 新增 kernel 导出 ⇒ PR 描述必须写「角色 + 为什么不能放在现有关口」，arch 事后抽查。
4. 一包一 owner 在舰队里**只能是名义 owner**：当前舰队只有一个 rd-fe 会话 ⇒ 建议按批串行（P0 → P1-A → P1-B → P1-C → P2 → P3a），不并行拆包，避免同仓未提交改动互相卷入（AGENTS.md 的 `guard:commit-scope` 已多次踩）。

---

## 三、AC 修订建议（逐条指编号）

| AC                    | 现状问题                                                             | 建议改为                                                                                                                                                                                                                         |
| --------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AC1**               | 「白名单内条目被使用 ⇒ 不红」表述含糊（assembly 与 legacy 混为一谈） | 「`layer-boundaries.json` 的 `assembly` 条目命中 ⇒ 不红；`legacy` 条目命中 ⇒ 仍红但计数允许；两者之外命中 ⇒ 红。`forbidden` 明确为 `@nao-todo/infrastructure`（含根桶与全部子路径）；`type` 依赖按 D1 口径处理」                 |
| **AC2**               | 「条目数 ≤ 进场基线」可被改基线数字绕过                              | 「`legacy` 条目数 ≤ **`git show HEAD:` 版本**的条目数（跨提交比较，非文件内数字）；且每条必须当前命中，失效未删 ⇒ 红」                                                                                                           |
| **AC3**               | 「A+B 共约 17 处 → ≤5」分组数与实际不符                              | 「组 A（6）+ 组 B（18）完成后，**运行时穿刺 27 → 1**（仅剩 `use-conflict-ux.ts`）；web 25→1 / desktop 2→0」                                                                                                                      |
| **AC4**               | 「白名单 = 0 且 grep 复核仅剩 2 处合法装配点」与实际装配面不符       | 「P1-C 完成后 `legacy` 运行时条目 = 0；`grep` 命中文件集合 **⊆ assembly 清单**（web：`data-plane.ts` + `binding.ts` + 可选 `ports/**`；desktop：`AppRoot.vue` + `binding.ts` + `use-desktop-session-renewal.ts` + `ports/**`）」 |
| **AC5**               | 只提「2 处死注释导入」                                               | 补：`packages/domain-*` 对 `@nao-todo/infrastructure` / `@nao-todo/presentation` 的**类型+值**引用均为 0（当前已 0，白名单为空，新增即红）；P3a 后 `domain-task` 不得 import `isAbsentStamp`/`SYNC_COMPARE_IGNORED_FIELDS`       |
| **AC6**               | 「< 600 行」会把 355 行非内核搬进新包                                | 改为**清单制**：「`packages/kernel` 只含 §四 Q4 清单内的文件与导出（183 行 / ≤20 导出）；`dependencies` 为空；源码零副作用（禁 `@nao-todo/`/`console.`/`localStorage`/`Date.now(`/`fetch(`）；`shared` 内不再存在核内导出」      |
| **AC7**               | 只保 web/desktop 构建，未要求 desktop 收口                           | 补：desktop 2 处 gate 穿刺同批收口（`syncPort`/`sessionPort`）；`@/hooks` 别名解析不变（`electron.vite.config.ts` 不动）                                                                                                         |
| **AC8**               | 「行为零变化」缺判定唯一性                                           | 补一条：pull 侧与 push `stale` 侧必须调用**同一个**合并纯函数（禁双实现，`grep` 计数 = 1）；冲突面板 diff 的等价实现必须是门面唯一导出                                                                                           |
| **AC9**               | 变异自证未覆盖白名单                                                 | 补：删除任一 `legacy` 有效条目 ⇒ 红（失效条目也是红）；把 assembly 文件移出白名单 ⇒ 红；`components/**` 引 assembly ⇒ 红                                                                                                         |
| **AC10**              | 缺 ADR 索引落地                                                      | 补：`docs/adr/README.md` 索引行随归档提交一并落（本会话不改 tracked 文件，见 §七 D8）                                                                                                                                            |
| **新增 AC11（建议）** | 判等双实现                                                           | 「全仓 `valuesEqual` 实现点 = 1；`sameWireValue`（或统一后）实现点 ≤1 且只用于线上哨兵；`domain-task` 的合并判定不出现第二套比较语义」                                                                                           |
| **新增 AC12（建议）** | 内核纯净无守卫                                                       | 「`packages/kernel` 的 `package.json` 无依赖 + 源码零副作用，由 `layer-boundaries.json` 的 `kernel-zero-deps` 规则守护」                                                                                                         |

---

## 四、实施顺序与里程碑（建议）

| 批       | 内容                                                                                                                                                                    | 出口判据                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **P0**   | ① `layer-boundaries.json` + 新守卫（含 assembly/legacy 两段）② 并入 CI `check` ③ 清 2 处死注释导入 ④ `valuesEqual` / `sameWireValue` 收敛（AC11 前置）                  | 守卫 rc=0；`legacy` 运行时条目 = 27；删任一条目必红（qa 变异）              |
| **P1-A** | 6 个文件（常量中立化 / 类型 `import type` 化 / 门面补 3 个导出 / 2 个 repo 工厂进 binding）                                                                             | `legacy` 27 → 21；全仓 `vp test` 0 红                                       |
| **P1-B** | 18 个文件 + 5 个端口（`syncPort` / `sessionPort` / `preferencePort` / `historyPort` / `bootstrapPort`）+ desktop 2 处 + `session-end` / `sync-refresh-runtime` 去 infra | `legacy` 21 → 1                                                             |
| **P1-C** | `use-conflict-ux` → `ports/conflict.ts`；展示 diff 走门面唯一 `equals`                                                                                                  | `legacy` = 0（运行时口径）；AC4 复核                                        |
| **P2**   | `packages/kernel`（183 行）+ 全仓消费侧改指 + `domain-no-shared-deep` 白名单逐条清零 + workspace/构建接线                                                               | AC6 + AC12；双端 build rc=0                                                 |
| **P3a**  | 5 条判定 → `domain-task/src/domain/policies/**`；infra 只留装配                                                                                                         | AC8 判定唯一性；`vp test` 0 红；`field-merge.ts` 行数下降（预期 −200 左右） |

> 顺序不可交换的理由：白名单机制必须在**任何**搬迁之前落地（否则存量计数没有唯一口径）；kernel 必须在 P3a 之前（P3a 的纯函数需要的 `Go`/`Pagination` 已在 kernel，否则领域包会新引 `shared` 深路径，抵消 P2）。

---

## 五、风险清单

| #   | 风险                                                        | 影响                               | 应对                                                                                              |
| --- | ----------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| R1  | 端口层变成「第二套门面」                                    | 27 处搬完但入口翻倍，比现状更难    | 守卫规则 5（`components/**` 禁引 assembly）+ 一个能力一个导出 + PR 模板写「为什么不能放 binding」 |
| R2  | 搬迁期间双端行为漂移（web 本地仓储 vs desktop）             | 同步/解锁路径回归                  | 端口实现双端同形；`@/hooks` 别名不动；双端 build + 既有用例全绿才合并                             |
| R3  | P3a 上移时 `isAbsentStamp`/忽略集被迫复制                   | 两套字段表 ⇒ 新的语义漂移          | 领域侧显式入参（`fields` 由 infra 传）；领域不得自带字段表；AC8 加「字段表唯一来源」断言          |
| R4  | `valuesEqual` 收敛触发同步行为变化                          | 伪 stale 判定口径改变 ⇒ 冲突数变化 | 先写「旧实现 vs 新实现」差分用例（对现有 fixture 全集），差异为 0 才替换；否则只改名不改语义      |
| R5  | 内核搬完后 `shared` 仍被深路径引                            | AC6 形同虚设                       | `domain-no-shared-deep` 白名单逐条清零，与 kernel 同批                                            |
| R6  | 白名单「只减不增」被 assembly 段绕过（把文件塞进 `ports/`） | 边界失守                           | `ports/**` 只允许被 `binding.ts` 引用；`components/**` 禁引；新增端口需 arch 抽查                 |
| R7  | 桌面 2 处 gate 收口破坏解锁/首拉时序                        | 冷启动不可用                       | 时序用例（`def10-bootstrap-order` 等既有套件）必须全绿；端口只转发不改顺序                        |
| R8  | 文档双源（PRD 指标 vs 报告数字）                            | 下批又出现口径争议                 | AC 只引用本报告 §一 表 1/表 2 的口径；PRD 改数字须同步本报告脚注                                  |

---

### 五.2 连带同步清单（改变既有条款 ⇒ 全部持有该结论的文档 + Owner）

> 2026-12-04 更新：PM 已裁定 **D1–D8 全部按建议通过**；`M AGENTS.md` / `M docs/tasks-state.md` 确认为 **PM 自己的改动**（非第三方在制），随首批 PR 入库 ⇒ 原「会被误 stash」的提醒撤回。

| 文档 / 条款                                        | 状态                                | 说明                                                                                                                                                                                                                        | Owner |
| -------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `AGENTS.md` §架构边界 第 1 条                      | ✅ 已改                             | 不再枚举文件，改为「以 `scripts/layer-boundaries.json` 的 `assembly` 段为准 + 三条准入（非渲染 / 不被 `components/**` 引 / 当前确有命中）」                                                                                 | PM    |
| `AGENTS.md` §架构边界 第 3 条                      | ✅ 已改（1 处建议微调）             | 四道上限已写入；但枚举词仍是「标识 / 时间口径 / 分页 / 错误与结果类型」，**未含**内核清单里的 `GetTasksOptions`（查询契约）与 `JsonObjectValueObject` ⇒ 建议补「+ 查询契约 / 无业务分支值对象」或直写「以 kernel 清单为准」 | PM    |
| `docs/prds/2026-12-04-ddd-convergence.md` AC1–AC12 | ✅ 已全量重写（含新增 AC11 / AC12） | 待 arch 复核终稿                                                                                                                                                                                                            | PM    |
| `docs/adr/README.md`                               | ⏳ 待归档时贴                       | 索引行见 ADR 附录                                                                                                                                                                                                           | PM    |
| `docs/tasks-state.md`                              | ⏳ 待归档后登记                     | T821 产物路径                                                                                                                                                                                                               | PM    |

> **基线权威性口径（新增，2026-12-04 PM 确认）**：穿刺数字以守卫脚本输出为准。但「脚本即权威」需三条约束，否则会变成「口径漂移即权威」：
>
> 1. 脚本必须输出**分项**（`files / assembly / type / runtime`）+ 逐文件清单，AC3/AC4 只引用分项里的 **runtime**，不引用总数；
> 2. 分类器必须有**夹具自测**（多行 `import type {`、行内 `{ type X }`、`export type`、副作用 `import 'x'`、动态 `import()` / `require()` 各一例 + 反例）——实测口径正确时结果为 `files 34 / assembly 5（web2·desktop3）/ type 2 / runtime 27（web25·desktop2）`，本报告已用独立实现复现两次一致；
> 3. 口径（roots、排除项、`*.d.ts` 是否计入、注释剥离）写进脚本头注释 + PR 描述；首次运行须在**干净工作树 + 固定提交**上跑，基线冻结后任何口径调整视为改基线 ⇒ 需 qa 复跑 + PR 说明。

## 六、范围外（未做）

- 未改任何源码 / 测试 / 构建配置 / `package.json` / CI；未建分支、未 commit、未 push。
- 未动 `packages/presentation-react`、`apps/mobile`（红线）。
- 未改 `docs/adr/README.md` 索引（tracked 文件，避免被他人 commit 的 `vp staged` 整树 stash 卷入；索引行见 ADR 附录，由 PM 归档提交时贴入）。
- 未做服务端（`nao-todo-server`）只读核对（P3a 判定不触 OCC 语义）；如 PM 要求，另行只读取证。
- 未跑测试/构建（评估类，不产生代码改动）；基线数字均为静态统计。

---

## 七、需 PM 拍板的决策点

| #   | 决策                                        | 选项                                                                                       | 我的建议                                                                                          |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| D1  | **类型依赖算不算穿刺**                      | (a) 不计（`import type` 已合规，登记在案）(b) 计（保守，基线 29）                          | **(a)**：运行时耦合才是本任务目标；未标 `type` 的裸命名导入仍按运行时计（fail-closed）            |
| D2  | **是否新增 `hooks/usecases/ports/**` 目录** | (a) 新增（唯一新增面）(b) 全部塞进 `binding.ts` 单文件                                     | **(a)**：单文件会变成 600 行门面；目录级白名单更易机械校验                                        |
| D3  | **assembly 名单**（7 条）                   | 认可 / 调整（尤其 `sync-refresh-runtime.ts`、`session-end.ts` 归 legacy 而非 assembly）    | 认可 7 条；两个 runtime 文件是「含策略的编排」⇒ 归 B 收口                                         |
| D4  | **kernel 清单**（183 行 / ≤20 导出）        | 认可 / 调整（`json-string` 是否去 `console` 后纳入；`desktop-update` 是否原地留 `shared`） | 认可；`json-string` 有条件进（去 `console` + 更名）；`desktop-update` 原地留 `shared`（最小改动） |
| D5  | **`constants/task.ts` 拆分**                | (a) 拆（查询契约进 kernel / 列偏好进 presentation）(b) 整份留 `shared`                     | **(a)**：`GetTasksOptions` 属领域查询语义，45+ 消费者；列偏好是 UI                                |
| D6  | **P3a 范围**（只上移 5 条）                 | 认可 / 扩大（把整行 LWW 也上移）                                                           | 认可 5 条；整行 LWW/OCC/journal 留 infra（跨 7 表 + 协议）                                        |
| D7  | **P3b 是否立项**                            | 现在做 / 观察后做 / 不做                                                                   | **不做**（判据见 Q6，4 条只沾 1 条）                                                              |
| D8  | **ADR 索引行由谁落**                        | 本会话改 tracked 文件 / PM 归档时贴                                                        | PM 归档时贴（本会话保持只写 untracked，避免 stash 风险）                                          |

---

## 参考来源

- [Composition Root · Mark Seemann](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) · 访问 2026-12-04 · 「对象图组装只应发生在组合根」——本报告 Q1 的「端组合根面唯一」直接采用。
- [Bounded Context · Martin Fowler](https://www.martinfowler.com/bliki/BoundedContext.html) · 访问 2026-12-04 · 限界上下文边界显式化；用于判断「整行 LWW 等跨 7 表策略不属于单一上下文」。
- [Shared Kernel · DDD 参考](https://ddd.fed.wiki.org/shared-kernel.html) · 访问 2026-12-04 · 内核须「明确边界且保持小」；对应 Q4 的清单制与 ≤20 导出上限。
- [Domain-Driven Design 摘录（Evans, PLoP 2002）](https://plopcon.org/pastplops/plop2002/final/DomainDrivenDesign_Excerpt_PLoP2002.pdf) · 访问 2026-12-04 · 持续集成/统一上下文要求；用于「一包一 owner 在单会话舰队里应串行」的判断。