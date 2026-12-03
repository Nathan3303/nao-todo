# PRD：任务仓储 list 的索引下推（Issue #376）

- 状态：待确认（等待开工卡批准）
- 更新：2026-12-03
- Owner：PM
- 指针：Issue #376 · ADR `docs/adr/2026-12-03-376-task-list-index-pushdown.md` · 架构评审 `docs/reports/376-arch-review.md` · 根因 `packages/infrastructure/src/persistence-local/repos/task-repo-impl.ts` `list()`
- 通道：`feat`（全通道）—— arch 判定需加 Dexie 复合索引迁移（ADR「决策」第 2 条），按开工卡约定升级
- 成熟度来源：ADR + 架构评审回执（`T809`，2026-12-03）

## TL;DR

- 做什么：把 `list()` 从「整表读取 → 全量过滤 → 全量构造 → 切片」改为「索引下推送候选 → 明文残差过滤 → 计数 → 排序 → 只对页内行解密构造」。
- 给谁：任务列表 / 视图切换 / 搜索根扫描的所有本地用户，收益集中在大库（≥1 万条）。
- 成功标准：5 万行默认组合 `limit=100` 从 753ms 降到 ≤400ms（CI 口径），且读取记录数与实体构造数 = 返回行数。
- 不做什么：不改仓储契约与分页语义；不铺复合索引矩阵；不动其它同构仓储；不动移动端。

## 一、问题证据

- **实测（main `074db0b8`，5 万行，5 次中位）**：`limit=100` = **753ms**，拆分 = 读取记录 **687ms** + 解密与实体构造 **49ms** + 排序 26ms。
- **`limit` 未生效**：`list()` 先 `where('userId').toArray()` 取回该用户全部记录，再逐条过滤、逐条解密构造实体、内存排序，最后 `slice` 分页 ⇒ `limit` 只影响切片量。
- **与 #373 的关系**：#373 把多页 sweep 换成单次大页，把搜索页 35.8s 压到 ~0.9s，但每次仍付一次约 0.75s 的全表成本 —— 只绕开未治本。
- **「整表解密」是旧口径**：当前构建 `cryptoService.encrypt` 已是 `plain:` 直通（历史密文仍可真解密）⇒ 真瓶颈是**整表读取**（687ms），解密仅 49ms。**只做惰性解密只能省 6%**，不足以为用户解决 5 万条卡顿。
- **索引现状**：`tasks` 有 `userId / parentTaskId / projectId / state / archivedAt / starMarkAt / givenUpAt / deletedAt / endAt` 单字段索引；默认组合（未删 + 未归档 + 未放弃 + 顶层）是**补集 + 交集**，单字段索引表达不了。
- **连坐成本**：子任务补拉对每个 root 父任务各发一次 `list`；任何「只取前 N 条」的调用方都在付全表代价。

## 二、目标指标

- **北极星拆解**：本地首屏「列表出数据」时间 → 分解为「仓储读取」「视图转换」「渲染」。本任务只买第一段，且是卡死大库用户的那一段。
- **主指标（CI 口径，5 万行）**：默认组合 `limit=100` **≤400ms（≤基线 50%）**。
- **结构性指标（主判据）**：该形态下记录层 materialize 行数 = **100**、`taskRecordToEntity` 调用 = **100**、`decrypt` 调用 ≤ **200**。
- **不回归指标**：`limit=50000` 显式全量 ≤ 基线 ×1.1；`name` / `description` 内容过滤 ≤ 基线 ×1.1（570 / 730ms 量级）。
- **浏览器观感期望（用户走查项，不作 CI 门禁）**：大库列表切换 ≤100ms。

## 三、范围 / 非范围

**范围**

- `LocalTaskRepoImpl.list()` 改为「驱动索引 + 明文残差过滤 + 计数 + 排序 + 页内解密构造」。
- Dexie 升 **v6**：新增 1 个复合索引 `[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]`，同一升级事务内把索引字段归一为 `''`。
- 写入归一唯一落点 `taskEntityToRecord` + 源级守卫；读边界把 `''` 还原 `null`（**`givenUpAt` 本批同补**）。
- 迁移对账判据、回滚手册、ADR 中登记的实现偏离。
- 文档漂移修正：`local-database.ts` / `task-repo-impl.ts` 里「AES 密文」的注释。

**非范围（含理由）**

- 其它同构仓储（`project-repo:176` / `tag-repo:101` / `pomodoro-repo:155`）；理由：本 Issue 只报 tasks 路径，范式可复用，另立单做，避免一次性扩大回归面。
- `pagination.total` 契约变更（async / 游标）；理由：会破坏既有分页语义与全部调用方，ADR 已否决。
- 复合索引矩阵 / 物化计数字段；理由：写放大 + 派生字段漂移 + 回滚更难，收益不及 1 个默认组合索引。
- 移动端（`packages/presentation-react` / `apps/mobile`）；理由：项目红线，本需求无用户可见变化。
- 浏览器的 wall-clock 数值进门禁；理由：CI 无浏览器环境，`fake-indexeddb` 的 wall 有模拟器放大，只作宽松闸门。

## 四、用户场景

- **大库日常**：5 万条任务的用户在「所有任务」与项目视图间来回切换，每次首屏付约 0.75s 空白；改后默认视图约 0.31s，项目视图约 33ms。
- **搜索根扫描**：#373 后搜索仍要取全量页（显式全量请求，允许慢），但根列表、子任务补拉、垃圾桶等有界查询不再付全表代价。
- **首次升级**：老用户打开应用触发一次 DB 升级（v5 → v6），本地数据被归一 + 建索引；升级过程不得出现列表缺行。

## 五、业务规则

- **契约不变**：`list()` 签名、返回结构、`pagination` 字段与语义（排序后 / 切片前 / 与 limit 无关）零改动。
- **语义不变**：默认排除已删 / 已归档 / 已放弃；`includeArchived` 优先级高于 `isArchived`；`state` / `priority` 多值；`priority` 语义序 + 脏值归 low；同档排序返回 0 保持稳定；`parentTaskId` 未传只查顶层。
- **收益边界**：内容过滤（`name` / `description`）与内容排序必须先解密内容且 `total` 要全量判定 ⇒ **不享受只解一页**，保留基线成本并可显式说明。
- **未知排序字段**（实体 getter，如 `isDone`）⇒ 回退旧整实体路径，语义不变。
- **归一不变量（记录层）**：`parentTaskId` / `deletedAt` / `archivedAt` / `givenUpAt` 一律字符串，空值 = `''`（`givenUpAt` 的「非法日期 = 未放弃」语义在归一后仍成立）。
- **读边界形状不变（实体层）**：`deletedAt` / `archivedAt` / `starMarkAt` / `givenUpAt` 还原为 `null`（`givenUpAt` 本批补上，现为直通）；**`parentTaskId` 保持 `''`** —— 既有实体形状即为 `''`，本批不改实体层取值，避免连带改筛选与视图转换口径。
- **同步比较不得造假冲突**：记录层 `''` 与 `null` 在同步比对中必须被视作同一空值；若需在比较层归一，属允许的实现选择，但必须在 ADR「后果与风险」登记偏离。
- **写入唯一入口**：本地写与 pull 落库都经 `taskEntityToRecord`；绕过即被源级守卫拦下。

## 六、NFRs（业务视角基线）

- **性能**：目标指标见 §二；`limit=50000` 与内容过滤允许仍慢（显式请求），但不得回归 >10%。
- **升级事务原子性**：归一与建索引在同一 `versionchange` 事务内完成，失败不得留下半升级库。
- **数据完整性**：升级后不得丢行、不得丢字段；对账判据必须可执行（见 AC7）。
- **兼容性**：旧库（v5，含 null/undefined/非法 `givenUpAt`）可直接升级；旧版本代码可读 v6 库（`''` 视为空），回滚路径需有书面手册。
- **可用性**：全部判定在本地 IndexedDB 内完成，不依赖网络、不新增依赖。
- **合规 / 红线**：移动端两包零改动；不改服务端契约。

## 七、AC

验证接缝：`LocalTaskRepoImpl.list()` 既有公开契约 + `packages/infrastructure/src/persistence-local/__tests__/` 的 fake-indexeddb 用例；观测 = 记录层候选行数 / `taskRecordToEntity` 调用次数 / `cryptoService.decrypt` 调用次数（spy 计数，先例 `t706-qa-spam-probe.test.ts:298`），wall-clock 仅作宽松闸门。**QA 已确认 2026-12-03（S1，不加上层接缝）**：迁移不改契约，上层「100 条正确返回」由既有 store / presentation 套件保持绿即证明；但**必须连带 `persistence-sync` 至少 1 条读 + 回写用例**（见 AC10）。

### 主路径

- **AC1** Given 5 万行混合数据（同用户，含已删/归档/放弃/子任务），When `list('limit=100')`，Then `total` 与旧实现一致、返回 100 条，且记录层 materialize = 100、`taskRecordToEntity` 调用 = 100、`decrypt` 调用 ≤200。
- **AC2** Given 同库，When `list('limit=100&page=2&sort=createdAt:desc')`，Then 返回 id 序列与「旧实现全量排序后 `slice(100,200)`」逐项相等。

### 异常

- **AC3** Given 库中无匹配，When `list('name=不存在的词')`，Then `total=0`、实体为空数组、不抛错、不回落首页。
- **AC4** Given 排序字段为实体 getter（如 `isDone`），When `list('sort=isDone:asc')`，Then 回退旧路径且结果与基线逐项相等（不得抛错、不得静默错序）。

### 边界

- **AC5** Given 5 万行，When `list('limit=50000')`，Then 返回条数 = `total`，wall ≤ 基线 ×1.1（显式全量请求，允许仍慢）。
- **AC6** Given 5 万行，When `list('name=找&limit=100')` 与 `list('description=找&limit=100')`，Then `total` 正确、`description` 只对 `name` 命中行解密、wall ≤ 基线 ×1.1（不享受本次收益）。
- **AC7** Given v5 旧库（含 `parentTaskId`/`deletedAt`/`archivedAt` 的 null/undefined 与非法日期 `givenUpAt`），When 升级到 v6，Then ① `verno === 6` ② 按 userId 取回全行、5 个索引字段均为合法键（string/Date，无 null/undefined/Invalid Date）③ 边界夹具（单用户、全默认字段）下 `where('[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]').equals([uid,'','','','']).count() === where('userId').equals(uid).count()` ④ 读回实体 `deletedAt`/`archivedAt`/`starMarkAt`/`givenUpAt` 为 `null`（`''` 不得泄漏），`parentTaskId` 仍为 `''`（既有形状不变）⑤ 断言 v6 stores = v5 stores + 该复合索引，其余索引逐字不变。参考等价法：`persistence-sync/__tests__/t697-ac5-migration.test.ts`。

### 负向闭环

- **AC8** Given 任何 `tasks` 写入路径，When 绕过 `taskEntityToRecord` 直接写裸 null/undefined，Then 源级守卫报错（配变异：绕过写法必红、合规写法必绿）。
- **AC9** Given v6 库，When 回滚到 v5 代码读取，Then `''` 被当作空值正常显示（结构性断言），且回滚手册写明「回滚期旧代码若写入 null，再升级需 bump 新版本重跑归一」。
- **AC10** Given 记录层归一为 `''`，When 同步比对（`sync-compare` / `sync-normalize` 逐字段 `JSON.stringify` 比）与回写，Then 不得产生假冲突 / 回声写（至少 1 条读 + 回写用例；`givenUpAt` 必须在列）。
- **AC11** Given 五种查询形态（默认组合 / 显式全量 / `name` / `description` / 分页第 2 页）与空结果，When 各自跑判据，Then 每条都配上「把下推改回整表 ⇒ 该条必红」的变异自证（变异映射见架构评审报告末节）。

### 设计一致性

- **AC12** Given 本批改动，When 跑既有仓储 / 同步 / 字段级基准用例，Then 零改动、零红（`list()` 签名、返回结构、`pagination` 语义、`putWithSyncBase` 行为均不变）。
- **AC13** Given `local-database.ts` 与 `task-repo-impl.ts` 的字段注释，When 阅读，Then 描述为「`plain:` 直通 + 历史密文可解」，不再称「AES 密文」。
- **AC14** Given 本批改动，When `git status --porcelain -- packages/presentation-react apps/mobile`，Then 输出 0 行。

## 八、上线闭环

- **发布形态**：随下一个 PATCH 发版（无用户可见能力变化，属性能与数据层整理）；发版说明用「说人话」措辞（大库列表更快 + 首次启动做一次本地整理），不暴露 `Dexie` / 索引 / 归一术语。
- **升级可见影响**：老用户首启会触发一次 v6 升级，期间界面无异常（不阻塞启动，按现有 loading 态呈现）。
- **监控 / 观测**：本地应用无线上监控 ⇒ 替代判据 = 迁移对账用例 + QA 5 万条 pre/post 实测 + 用户走查（大库切换手感）。
- **回滚**：`git revert <squash>` 单条回滚；数据侧靠 Dexie 高版本静默适配，回滚手册写进任务目录 `followups.md` 指针。
- **失败预案**：若发布后出现列表缺行 ⇒ 立即 revert（数据仍在，归一可逆：`''` → null 由 `taskEntityToRecord` 下一次写入自然纠正），并在 Issue 上留证据。

## 九、变更治理

- 本 PRD 与 ADR / 架构评审 / QA 报告 / 台账同属一个任务 PR（禁单开文档 PR）。
- ADR 状态在实现完成后由 arch 从「提议」改为「接受」，实现偏离必须登记在 ADR「后果与风险」。
- 版本记录：`CHANGELOG.md` + `docs/releases/<version>.md` 登记本次性能与迁移事实；SemVer 判定 PATCH。
- 范围变更（如把同构仓储并入本批）必须回到开工卡重新确认，不得在实现中扩面。

## 十、优先级

- **战略筛子**：① 直接贡献「本地首屏响应」这一体验北极星 ⇒ 通过；② 壁垒分 3（性能工程，竞品同样可做，但差距在数据层设计）⇒ 通过；③ 不做则大库用户 3 个月内流失风险中等 ⇒ 不否决，定为 **Must**（用户 2026-12-03 已指定处理）。
- **MoSCoW**：Must（默认组合路径）· Should（迁移对账与守卫）· Could（浏览器 wall 进门禁）· Won't（复合索引矩阵 / 同构仓储并入本批）。
- **RICE**：Reach 1.0（全部本地用户，大库受益最大）× Impact 2（大库显著、小库无感）× Confidence 0.9（已出原型实测）× Effort 0.5 人月 ⇒ **3.6**。
- **Kano**：性能属基本型（Must-be）—— 缺失时用户不会抱怨「功能没有」，而是直接离开 ⇒ 与 RICE 结论一致，不额外做加法。