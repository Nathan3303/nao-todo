# T809 / #376 仓储 list 索引下推 · 架构评审报告

- 状态：已定稿 · 更新：2026-12-03 · Owner：arch-designer
- 指针：Issue #376 · ADR `docs/adr/2026-12-03-376-task-list-index-pushdown.md` · 根因 `packages/infrastructure/src/persistence-local/repos/task-repo-impl.ts:480`

## 结论与第 8 条判定

- 可行性：**可行**（技术签字通过）。**仓储契约不改**（方法签名 / 返回结构 / `pagination` 语义 / 字段级基准 / 同步队列零改动）；**需要加 1 个 Dexie 复合索引迁移 = YES** ⇒ 按 PM 开工条件，本任务应从 `fix` 升 `feat` 全通道，**待 PM 拍板**后回完整开工卡再动代码。
- 依据（main `074db0b8`，5 万行，5 次中位）：`limit=100` **753ms** = 读取记录 687 + 解密与实体构造 49 + 排序 26。**只做「惰性解密」仅省约 49ms**（687ms 在整表读取）⇒ #376 期望 2 单独不成立；默认组合无索引可用，单字段索引无法表达补集 / 交集。

## 必答清单（1–8）

1. **可下推形态**：已有单字段索引可作驱动键 —— `userId` / `parentTaskId` / `projectId` / `state` 等值；`isDeleted=true`→`deletedAt`、`isArchived=true`→`archivedAt`、`isGivenUp=true`→`givenUpAt`、`isStarMarked=true`→`starMarkAt`（`.above('')`，索引只含非空值）；`relativeDate` 正向四档（today/tomorrow/week/month）→ `endAt` 范围。
2. **不可下推（记录层残差）**：`priority`（语义序 + 脏值归 low）、`tags`（数组且无 `*tags` 索引）、`isDeleted=false` / `isArchived=false` / `isStarMarked=false`（补集无法索引）、`relativeDate` 负向两档（空 / 非法 `endAt` 需保留，索引范围会漏）、`name` / `description`。**单字段够不够**：单条件够；默认组合（未删 + 未归档 + 未放弃 + 顶层）**不够 ⇒ 必须复合索引**。
3. **惰性解密边界**：`name` / `description` 过滤及内容排序必须先解密内容，且 `total` 要求全量判定 ⇒ **不能 early-exit 到「只解一页」**。采用「结构过滤 → 只解 `name`（命中才解 `description`）→ 计数 → 排序 → 只对页内行构造实体」；**不享受只解一页收益**的路径 = 内容过滤 / 内容排序 / `limit=50000`。
4. **`pagination.total`**：索引等值形态用 `.count()`（不读记录、不解密）；带残差谓词的形态 = 读驱动候选（记录层明文）过滤后 `length`，仍不解密；内容过滤形态必付内容解密。语义保持「排序后、切片前、与 limit 无关」。
5. **`sort` 逐字段**：可走索引序 = `id`（主键；复合索引等值前缀下迭代序 = 主键 asc，已用乱序插入 5 万实测 t000001…t000109 严格升序）。只能内存排序 = 明文记录字段 `createdAt` / `updatedAt` / `startAt` / `endAt` / `remindAt` / `archivedAt` / `starMarkAt` / `givenUpAt` / `deletedAt` / `sortId` / `checkItemCount` / `commentCount` / `subtaskCount` / `state` / `tags`（读候选、不解密），`priority`（语义序、不解密），以及 `name` / `description`（**需解密内容**，见第 3 条）。未知 / 实体 getter 字段（如 `isDone`）⇒ 回退旧整实体路径，语义不变；同档返回 0 的稳定排序口径不变。
6. **基线重测口径**：main `074db0b8`（当前工作区即该提交；harness 全在仓库外 `/tmp/t809/`，跑完删除、不进 CI / 不进工作区）；同一 seed 50,000 行；Node 24.22.3 + `vpx` + fake-indexeddb 6.2.5；预热 1 次 + 5 次中位。基线 753ms 与 #373 的 758ms 同量级 ⇒ 口径可复现。当前构建 `encrypt` 为 `plain:` 直通（历史密文仍可真解密）⇒ 49ms 是解密成本**下界**；方案对历史密文同样成立（只解页内行）。
7. **目标值（建议）**：5 万 `limit=100` 默认组合 **≤400ms（CI 口径，≤基线 50%）**，结构性判据 = 读取记录 100、实体构造 100（解密 200）；浏览器期望 ≤100ms（用户走查，不作 CI 门禁）。`limit=50000` **≤基线×1.1**（实测 727ms；允许仍慢，**这是显式全量请求**）。内容过滤 ≤基线×1.1（实测 717 / 730ms），不计入收益。
8. **同构清单（只列不改）**：`repos/pomodoro-repo-impl.ts:155`（整表 + 全解密）、`repos/pomodoro-record-repo-impl.ts:93`（整表读取 + 排序，已只解页）、`repos/project-repo-impl.ts:176`、`repos/tag-repo-impl.ts:101`（整表 + 全解密，量小）；`repos/task-comment-repo-impl.ts:112` / `repos/task-check-item-repo-impl.ts:117` 按 taskId 取子集，**不是**同构风险。建议另立单复用「驱动索引 + 页内解密」范式。

## 五种形态 wired 判据 + 变异自证（数值为本报告 seed 口径）

- **A 默认组合 + limit=100**（作用域：整表 / 默认组合）：`total=45500`、返回 100、`taskRecordToEntity` 调用 = 100、`decrypt` 调用 = 200、页内 id 升序。变异「路由改回整表 userId 读」⇒ 两个计数变 45500 ⇒ **红**。
- **B limit=全部（50000）**（整表 / 显式全量）：返回 = `total` = 45500，耗时 ≤基线×1.1。变异「忽略 limit」⇒ 返回被截断 ⇒ **红**。
- **C `name=找`**（字段 / name）：`total=3000`、返回 100；`name` 解密次数 = 结构命中数（45500，证明内容路径未被伪装成下推）。变异「跳过内容过滤」⇒ total 变 45500 ⇒ **红**。
- **D `description=找`**（字段 / description）：`total=1000`；`description` 只对 name 命中行解密。变异「用 name 顶替 description」⇒ total 错 ⇒ **红**。
- **E 分页第 2 页**（分页 / total）：ids 与「一次性取全量后 `slice(100,200)`」逐项相等，total 与第 1 页一致。变异「忽略 page/offset」⇒ 与对照不符 ⇒ **红**。
- **F 空结果**（整表 / 内容过滤）：`name=不存在` ⇒ `total=0`、`entities=[]`、不抛错。变异「无命中回首页」⇒ **红**。
- **观测方式**：repo 构造器已接受 `db` 注入 ⇒ 测试用 Proxy 统计 `toArray` / `bulkGet` 的 materialize 行数，配套 `vi.spyOn(cryptoService,'decrypt')` 与 `taskRecordToEntity` 调用计数；**禁止把 wall-clock 当唯一判据**（fake-indexeddb 是模拟器，浏览器数字另测）。

## 数据通道与迁移路径（PM ①）

- 数据流：全部走函数参数 / 返回值与本调用内的 Map / 数组，**不新增模块级可变状态、无全局**。
- 迁移：DB **v6** —— `.stores()` 的 `tasks` 增 `[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]`；`.upgrade(tx => tx.table('tasks').toCollection().modify(normalize))` 把 `parentTaskId` / `deletedAt` / `archivedAt` 的 null/undefined、`givenUpAt` 的 null/undefined 与**非法日期**归一 `''`（`givenUpAt` 必须按 `isGivenUpBy` 口径，否则「非法值=未放弃」的现有语义会漏行；同一 versionchange 事务，改写会维护索引）。
- 旧库兼容：读边界 `isAbsentStamp` / `isNotDeleted` 已把 `''` 与 null 等价；pull 落库本就写 `''`；converter 读时 `''`→null ⇒ 实体与同步契约不变（**`givenUpAt` 现未做该归一，需同批补上**，否则同步三态形状从 null 变 `''`）。写入归一唯一落点 = `taskEntityToRecord`（本地写与 pull 共用），配源级守卫扫描 `tasks` 写入点。
- 迁移对账：升级后断言「`I1` 前缀计数 == `userId` 计数」（全行都在索引内，防漏归一导致列表不可见）。
- 回滚：Dexie 4 对高版本库静默适配（`docs/reports/346-audit-log-final-verify.md` 的 `t697-ac5` 实测先例）；旧代码视 `''` 为 absent 可读。**若回滚期旧版写入 null，再升级不会重跑 v6 归一 ⇒ 回滚手册要求 bump 新版本重跑归一**。

## 范围外（未做）

- 只出方案：**不改源码、不加索引、不执行迁移、不跑实现**；不做复合索引矩阵；不改 `total` 契约；不同构仓储（清单见「必答清单」第 8 条）；不做浏览器 / 真机走查。
- 发现（文档漂移，不阻塞）：`local-database.ts:8-11` 与 `task-repo-impl.ts:81-84` 仍把 `name` / `description` 描述为 AES 密文，实际 `cryptoService.encrypt` 已是 `plain:` 直通（历史密文仍可真解密）。建议随实现顺手改注释。