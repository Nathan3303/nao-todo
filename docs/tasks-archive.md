# 任务状态归档（已完成批次 · 逐字留存）

> 自 `docs/tasks-state.md` 搬出，**正文逐字保留**（仅补批次锚点标题与本次合并后补记的尾行使）。追溯时读本文件 + `CHANGELOG.md` + `docs/prds/` + `docs/adr/`。
> 归档时间：2026-12-07（DDD 收敛四批合并后）。更早流水（2026-11-13 前）在 `docs/archive/tasks-state-history-2026-11-20.md`。

<a id="batch-421"></a>

## 421 · 2026-12-04 DDD 业务收敛治理（P0–P3a · 已合并 `515fa5b7`）

**🔧 2026-12-04 DDD 业务收敛治理（`refactor` · 立项 · Issue #421）** — 用户 2026-12-04 决策：**丢弃「队列共同维护一个业务包 / 跨仓 npm 复用」，只做本仓收敛**；**arch 必参与**（划界与 P3b 评估）。

- **PRD**：`docs/prds/2026-12-04-ddd-convergence.md`（9 模块 / AC1–AC10 / 四批 P0→P1(A+B)→P2→P3a；P3b 仅评估）。
- **基线（PM 静态体检，非测试 LOC）**：domain **6,953** · infra **15,508**（`persistence-sync` 6,762 / `persistence-local` 4,820）· web **28,553** · desktop 4,640。领域层：6 上下文包 / 实体 19 / 值对象 29 / 领域服务 13 / 用例 40 / 仓储接口 13。
- **三层溢出**：① 展示层穿刺持久化 **27 处**（29 引用 − 2 合法装配：`binding.ts` / `data-plane.ts`）② 内核被埋（`shared` 8,900 行，内核候选 `types`+`valueobjects`+`constants` = **538 行**）③ 同步判定住在 infra（6,762 行）· 守卫仅 3 条，无「展示层禁引持久化」「领域层禁引 infra」。
- **派单**：`T821` arch-designer（✅ 2026-12-04 已派，8 问评估：边界方向 / P1 分组 / 门面层位置 / 内核抽取 / P3a 判定清单 / P3b 代价 / 白名单机制 / owner 划分）。产物 `docs/reports/2026-12-04-ddd-convergence-review.md`（untracked）。
- **下一步**：arch 回执 → PM 出开工确认卡（含分批与验收判据）→ 用户确认后派 P0（守卫 + 白名单 + 清 2 处死导入）。
- **✅ `T821` arch 回执 = 有条件可行（2026-12-04，产物 `docs/reports/2026-12-04-ddd-convergence-review.md` 450 行 + ADR 73 行）**：边界是**债**（非架构允许）· 机械规则 = 仅 `layer-boundaries.json` 的 `assembly`（7 条）可引 infra · P1 重算 **A 6 / B 18 / C 1**（运行时 27 = web 25 + desktop 2；组 C 不必等 P3a）· 门面两分口径（业务规则→`domain-*/application`，端运行态→`hooks/usecases/ports/**` 经 `binding.ts`）· kernel **只 183 行够格 / ≤20 导出**（`Go<T>` 进；`desktop-update`/`response`/`query-options`/`*-keys` 不进）· P3a 上移 5 条 / 留 infra 9 条（关键：`mergeBusinessFields` 只对 `tasks`×`upsert`×`fieldBase` 生效）· **P3b 建议不做**（4 条判据只沾 1 条）· 白名单六道校验 · owner 划分（6 领域包 + kernel + 收口 = rd-fe；守卫/CI = rd-infra；qa 变异复核）。
- **PM 裁定 D1–D8**：全按 arch 建议（D1 类型依赖不计但登记、D2 新增 `ports/**`、D3 assembly 7 条、D4 kernel 清单 + `json-string` 条件进、D5 拆 `constants/task`、D6 P3a 只上移 5 条、D7 **P3b 不做**、D8 ADR 索引 PM 归档时贴）。
- **基线权威性口径（arch 追加，已采纳）**：脚本输出分项 + 逐文件清单（AC 只引用 runtime）· 分类器 5 类夹具 + 反例 · 口径写进脚本头注释、首跑限定干净工作树 + 固定提交。golden = `files 34 · assembly 5 · type 2 · runtime 27`（首跑不符 ⇒ 先逐文件 diff，不许直接改 AC）。
- **✅ 用户批准开工（2026-12-04）**（P3b 不做、先只批 P0 为默认口径）。
- **`T822` P0 已派（2026-12-04）**：分支 `refactor/421-p0`（自 `origin/main` `11de420c`，顶端 PM 文档提交含 PRD/评审/ADR/AGENTS/台账）→ rd-infra：`scripts/layer-boundaries.json`（assembly 7 / legacy 27）+ `scripts/guard-layer-boundaries.mjs`（六道校验 + 分类器夹具）+ `package.json` / CI 接线 + 清 2 处死导入。验收：golden 逐条相等 + 三种变异红 + 全仓 0 红。
- **分支策略（arch 提醒，已改）**：原本「一条分支四个 PR」改为**每批一条分支**（`refactor/421-p0|p1|p2|p3a`，各自从 `origin/main` 拉），避免 squash 后 PR2 重复携带已合并改动。
- **`T822` 回执（`778e6d57`，PR #422 draft）**：golden 四项逐项相等（`files 34 · assembly 5 · type 2 · runtime 27`）· 六道校验 + 16 例夹具 · 三种变异红证据 · `vp check` 0 error / 全仓 4071 例 0 红 / 六守卫 rc=0 / 双构建 rc=0 / 移动端 0 行。
- **`T823` arch 复核 = 两条验收 PASS，但 4 处缺陷（已打回 `T825`）**：**M3（高）** 基线取 `HEAD` = 被测提交自身 ⇒ 「只减不增」在 CI 里从未生效（checkout `fetch-depth:1` + pre-commit 不跑守卫）· **M2（高）** 比数量非集合 ⇒ 换位绕过 · **M1（高）** `entry.modules` 不参与判定 ⇒ 同文件换/加模块绿 · **M4（小）** `stripComments` 删换行 ⇒ 16/27 行号错。附：要求删 `naiveKindOf`（自证式证据）· 给了 ADR 索引行最终文字。
- **`T825` 返工完成（`69e4c41b`）**：M1 modules 双向相等 · M2 键集比对 · M3 base ref 三态（`unresolved` fail-closed）· M4 行号改「说明符行」；每项双向红/绿；M3 用三种 base 并列证明「取 HEAD 等于自证」。
- **`T826`/`T829` arch 复验**：M1/M2/M3(本地)/M4/3b 均 PASS；新抳出 ① `assembly.patterns` 缺跨提交约束（塞违规文件进 patterns ⇒ 绿）② base JSON 损坏降级为「基线首建」（fail-open）③ 直推 main 时 base 退化成自比对。
- **`T827` 修完（`fdf8bb46`）**：删 `matched`（仅 note）· `assembly.patterns` 纳入集合比对（新增即红）· base JSON 损坏单列 `invalid` fail-closed · CI env 改 `event.before`。P1 模拟（建 `ports/x.ts`）**绿**。
- **`T824` QA 复验（`e61fa291`）**：`778e6d57` REJECT / `69e4c41b` PASS / `fdf8bb46` PASS；自写全仓兜底扫描 0 例外；全仓 502 文件 / 4077 例 / 0 红（测量提交 `69e4c41b`）。**残留**：`F2`（P2）`stripComments` 被正则字面量含 `/*` 骗过 ⇒ 越界可恒绿 · `F3`/`F4`（P3）· `F5`（信息）。
- **`T830` 末轮修完（`92ef968f`）**：注释改**等量空格掩码**（行号零偏移）+ **未闭合 `/*` 不当注释**（正则骗不过）；采纳 QA 预埋的「判注释区之外丢失，不判数量差」（避开 `use-task-history.ts` 假阳性）；**校验 3c** 稳态校 `legacy.baseline`；F4 包 try/catch 输出同形 FAIL 块。夹具 **33 例 0 红**，P1 模拟仍绿。
- **`T834` QA 合并闸门 = PASS**（`79874da6` 正则态修复后）：A 型构造与 `=>` 形态均红、假阳性面全绿、reader 四态夹具有牙、真实仓 = golden。残留 **P3** 同族（非前缀位置正则 + 类内 `/*` + 尾部块注释）⇒ **Issue #423**（彻底解 = AST/词法解析或把 `)`/`]` 后 `/` 纳入候选）。
- **✅ P0 已合并（2026-12-04）**：PR #422 → squash **`d09e60be`**（`11de420c..origin/main` = 1 条、无 `wip()`、远端分支已删、CI 双绿、PR 描述已换终稿）；Issue #421 **保持 OPEN**（P1–P3a 未完）。
- **P1 在制**：分支 `refactor/421-p1`（自 `origin/main` `d09e60be`）；输入 = `docs/reports/2026-12-04-p1-port-mapping.md`（5 列 27 行 + 7 端口模块 + 3 硬约束 + U1–U3 已裁定）。终态期望：`files 41 · assembly 12（web 9 / desktop 3）· type 0 · runtime 0`、`legacy.entries=0`、`baseline 0/0`。
- **✅ P1 已合并（2026-12-04）**：PR #424 → squash **`1f157199`**（`d09e60be..origin/main` = 1 条、无 `wip()`、远端分支已删、PR 描述七项终稿、CI 双绿）；合入树终态复跑 `guard:layer-boundaries` = `files 12 · assembly 12 · type 0 · runtime 0`。Issue #421 保持 OPEN（P2/P3a 未完）。
- **✅ P2 已合并（2026-12-04）**：PR #425 → squash **`15bf65a6`**（`1f157199..origin/main` = 1 条、无 `wip()`、远端分支已删、CI 双绿）。终态：`packages/kernel` 7 文件 / **209 行**（`wc -l` 口径）/ 17 导出 / `dependencies: {}` / 单入口 / 无 shim。222 文件改动，业务逻辑 0（QA 独立复算：200 代码文件仅 3 处非 import 差异，全为预期项）。
- **P2.1 挂账 → Issue #426**：`G1` 注释未剥致假红 · `G2` 模板字面量动态说明符漏拦 · `G3` 单行文件计 0 行 · `JsonStringValueObject` 类名待授权 · `ViewObjectBase` 待搬 · domain→shared 其余 22 文件。
- **P3a 在制**：分支 `refactor/421-p3a`（自 `15bf2306`→ 实为 `15bf65a6`）；先由 arch 出「5 条判定的精确边界 + 判等收敛口径」，再出开工卡向用户确认（本批动同步语义，风险最高）。
- **P2 立批留痕（用户已授权）**：分支 `refactor/421-p2`（自 `1f157199`）· owner `rd-infra`（P2 属包/构建接线面，与 arch 原映射的 rd-fe 不同，PM 裁定）· **用户 2026-12-04 授权改移动端 8 处 type-only import**（`packages/presentation-react/src/logic/*.ts` 引 `GetTasksOptions` / `GoError`；仅改 import 路径、零逻辑），红线例外已留痕。
- **P1 收口（QA `T844` PASS，head `56118b76`）**：27 处运行时穿刺 **27 → 0**；终态 `files 12（扫描 291）· assembly 12（web 9 / desktop 3）· type 0 · runtime 0`、`legacy.entries=[]`、`baseline` 全 0；命中集合 ⊆ assembly 清单（12 文件）。行为零变化（27 入口换过）：`mirrorCount` 显式表名无默认、冲突八出口薄转发、登出五步 / 广播四步 / 引导链 / desktop 两 gate 不变。
- **P1 复核轮次**：`T836` 提交 1（端口骨架 + A 组，runtime 27→19）→ 提交 2（B+C 整切换，19→0）→ 提交 3（终态证据文档）· `T837` arch 签名对拍（4 个 delta 全准、命名 `clearCredentials`、dexed 指 5 个死接口）· `T839` arch 终态结构复核（4 条口径外决定全准；`files 41` 是它的算术错 `34−27−2+7=12`）· `T838` QA 全量（发现 CI 首轮 4 红）· `T840` QA 复核修复（6 变异、白名单收紧不是放宽）· `T841` arch 裁定「有条件批准但没到位」（原语第二落点 + 棘轮退化成验名字）· `T842` 修四条 · `T844` QA 8 变异 8/8 符合预期 ⇒ **PASS**。
- **新增判序断言（+2 例）**：`t836-restore-before-start`（`checkAndCleanExpired < restoreMirrorStatus < start`）、`t836-signout-order`（五步 + boundary→broadcast），各带变异必红证据。
- **教训（写进派单口径）**：① **子包全绿不覆盖跨根棘轮** —— `apps/*` 全绿而 `packages/shared/requester/__tests__` 的 seam 扫描红；凡动「跨端装配 / 原语落点」必跑 `packages/shared` 或全仓。② **双路复核互补**：QA 验「绕过能否被抓」（6 变异），arch 验「同一处实现被抽空能否被抓」（验内容 vs 验名字）——后者只有 arch 抓到。③ **变异必须改实现**，改断言文本式假变异不算通过。④ **同名不同义最易被顺手替换**（`clearSessionCredentials` vs `clearCredentials`），facade 用后者并写差异注释。⑤ P1 后 `origin/main` 已带 0 条目基线 ⇒ 后续批次本地跑守卫必须 `LAYER_BOUNDARIES_BASE_REF=origin/main` 且先 fetch。
- **`T832` arch 出 P1 去向表（done）**：5 端口接口（sync/session/preference/history/conflict）+ 2 个实现平移（bootstrap/sync-refresh）= 7 模块，非 27 薄壳；`binding.ts` **不拆**（只加 4 个仓储工厂，149→158 行）；C 组在 P1 内做不等 P3a；组件禁直连端口（9 个走 `hooks/*-facade.ts`）。
- **PM 已做**：ADR 转「已接受（待落地）」+ ADR 索引行原文字入库（`f5fb199d`）；修复一次自己把 `docs/adr/README.md` CRLF 转 LF 的假 diff（回滚重做、二进制写入）。
- **⚠️ 调度教训（2026-12-04）**：所有会话**共用同一个 worktree** ⇒ 「RD 改码」与「QA 全仓测试」不得并行（已出现 4 条 `Test timed out in 5000ms` 假红，单跑全绿）。后续批次：**改码与重负载跑必须串行**，或明确指定一方用固定提交的隔离 worktree；派单时写明谁先谁后。

<a id="batch-376"></a>

## 376 · 2026-12-03 仓储读取性能根因（已合并 `a1e1f04d` · 已发版 v1.22.4）

**🔧 2026-12-03 仓储读取性能根因（`feat` · ✅ 已合并（squash a1e1f04d）+ 已发版 v1.22.4 · Issue #376）** — 分支 `feat/376-repo-list-index-pushdown`（自 `origin/main` `074db0b8`，HEAD `2f00017e`）；用户 2026-12-03「开工」= 开工确认通过（轻通道，无 9 模块 PRD）；后经 arch 判定需 Dexie v6 迁移 ⇒ 用户批准升 `feat` 全通道。

- **✅ 收口结论（2026-12-03，T818 PASS）**：QA 四轮（T812 REJECT → T814 PASS → T816 PASS → T818 PASS）含两轮返工后全部通过，**无未过项**。最终数字（QA 同批口径）：首屏 `limit=100` 988→**333ms**（mat=100 / decrypt=200 / count=1）· 项目视图 46000→**10200 行** @134ms · `state=todo` 17000→15334 @232ms · `limit=50000` **0.90**（不回归）· 内容搜索 **0.95**（比改前更快）· 深页 `page=20`（offset 1900）**20845 → 806ms**（`PAGED_OFFSET_MAX=100` 超限整读）· 7 翻页形态与 28 查询形态 ids/total 与基线全等。门禁：全仓 **501 文件 / 4055 例 / 0 红** · `vp check` **0 error / 1660 文件** · 六守卫 rc=0 · 移动端 **0 行** · v6 无 v7 · 公开契约零改动。
- **遗留（三出口已定）**：① `#419`（`putWithSyncBase` 运行期空戳断言，跨表入口另批）② ADR 偏离 7 的静态守卫逃逸面 ①–⑤（已逐条登记，靠行为用例兜底）③ 浏览器/真机 wall 与深页手感（用户走查；CI 无浏览器；上限偏保守可上调）· `F5`/`F6`/`F13`（P3 口径类）不返工。
- **合并与关单（✅ 2026-12-03 已完成）**：rd-infra 在 PR #418 按用户 2026-12-03 指令执行 squash 合并 ⇒ main **`a1e1f04d`**（`074db0b8..origin/main` = 1 条、远端分支已删、无 `wip()`）；**Issue #376 已于 2026-12-03 关闭**（PM 关单）；本批归档，发版纳入 `v1.22.4`。
- **✅ 已合并 + 已关单（2026-12-03）**：PR #418 → squash **`a1e1f04d`**（`074db0b8..origin/main` = 1 条，远端分支已删，无 `wip()`）· Issue **#376 CLOSED**（附验收摘要 + 遗留指针）· PR 描述已换终稿后 ready。**小扇门**：`dc72b2ec`（台账收口）已随 squash 进 main。
- **发版中**：`T820` rd-infra（✅ 2026-12-03 已派）——`nao/release-v1.22.4`：三处 `version` → 1.22.4 · CHANGELOG 段 · `docs/releases/v1.22.4.md`（PM 给定逐字正文）· 台账「待合并」改实 + `stash@{1}`（T809 发布后事实）回填。合并后 PM 打 tag `v1.22.4` + `gh release create`（标题 = 裸版本号）。

- **根因（PM 读码复核）**：`task-repo-impl.ts` `list()` = `where('userId').toArray()` → JS 逐条过滤 → **逐行解密全部命中行** → 内存排序 → 最后 `slice` ⇒ `limit` 只影响切片量，不影响读取/解密量（#373 的 758ms 即此）。
- **边界（须 ADR 写明）**：`name` / `description` 内容过滤必须先解密 ⇒ 该路径无法惰性化；`pagination.total` 是排序后切片前总数，计数不能付解密代价；`sort` 逐字段判「可走索引 / 只能内存排序」。
- **范围**：只动 `tasks` 仓储 `list()`；`project-repo:184` / `tag-repo:109` / `pomodoro-*` / `task-comment:120` 同构模式**只出清单另立单**。
- **升级条件（默认，可否决）**：ADR 若判定「必须改仓储契约或加 Dexie 复合索引迁移」⇒ 升 `feat` 全通道并重出完整开工卡。
- **DoD 四类**：产物 = `docs/adr/2026-12-03-376-task-list-index-pushdown.md` + 实现 + QA 报告 · 验证 = 5 万条 `limit=100` pre/post 对照（多次 + `git worktree` 固定 commit）+ `limit=50000` 不回归 + `vp test --run` 0 红（报文件数/例数）+ `vp check` 0 error + 四守卫 rc=0 + 移动端红线 0 行 · 遗留 = 三出口（零遗留也写「无」）· 交接 = 本文件 + 会话回收。
- **派单**：`T809` arch-designer（✅ 回执 done(full)）· `T810` qa 接缝确认（✅ 回执）· `T811` rd-infra（✅ 回执，`eb35b069` + PR #418 draft，CI `check`/`test` 双绿）· `T812` qa（✅ 2026-12-03 已派 / qa2 idle 投递，独立 pre/post + 全仓回归 + 变异自证，等回执）。PR owner `rd-infra` · Reviewer `arch-designer` + `qa`。分支 `feat/376-repo-list-index-pushdown`。
- **`T812` qa 复验 = REJECT（2026-12-03，产物 `cda85d64`）**：阻塞 = **F1** AC5 `limit=50000` ×1.68（683→1145）· **F2** AC6 内容过滤 ×1.24/1.24/1.26；另 **F3**（P2）路由偏离 ADR：`candidateQuery` 默认组合判定先于 `projectId`/`state` ⇒ 两视图读满 46000 行（应 ≈9000/15334）· **F4**（P2）AC8 守卫无三元分支缺口（`F5`/`F6` P3 挂账）。**语义/迁移/AC1 主路径/全仓门禁全成立**：AC1 673→268ms（mat=100、decrypt=200）· 全仓 500 文件/4040 例/0 红 · `vp check` 0 error · 五守卫 rc=0 · 移动端 0 行 · 13 形态 ids/total 全等。成本归因：复合索引 `count()` 259ms 占 A 大头；`where('userId')` 11.5µs/行 vs 复合游标 16.5µs/行。
- **`T814` qa 复验 = PASS（`ce92f554`，2026-12-03）**：F1/F2 清零（同批 5 次中位：A 0.37 / B **1.03** / C 0.96 / D 0.95 / D2 0.95 且 decrypt 50700 未退化；B `count()=0`）· F3 八分支全可达且候选行数落地（`parentTaskId` 1 / `isDeleted` 1020 / `projectId` 10200→9000 @134ms / 单值 `state` 17000→15334 @232ms / `starMarkAt` 1646 / `isGivenUp` 1020 / 默认 100 / 兜底 50000）· 28 形态 ids/total/pagination 全等 · 定点 111 文件/816 例/0 红。**遗留 P2 ×3**：**F7** 深页 `offset` 超线性（1900→17.6s / 5000→119.7s / 19900→240s 未完，T811 起存在）· **F8** 顺序断言不可杀（夹具与 id 同序）· **F9** AC8 与 ADR 偏离 7 不符（`writesTasks` 门控致 converter 体从未被扫；6 类逃逸已验证）+ F10（P3，判据裕度 < 噪声）。
- **PM 裁定（合并前）**：F7/F8/F9-① **随本 PR 补**（`T815`，改动面各 ≈1 行 + 用例）· F9-②（`putWithSyncBase` 运行期断言）**另开 Issue #419**（跨表共用入口，不在本批）· F10 口径采纳：性能判据固定为「结构性计数 + 同批 ≥5 次中位」，裕度不再单独作为唯一判据。
- **返工小轮**：`T815` rd-infra（✅ 回执 done(full)，`d7fa93a1`，5 文件 /+191−33）——`PAGED_OFFSET_MAX=100`（含边界；实测交叉点 n≈100，拟合法与 fake-indexeddb 局限已写进 ADR）· 反序夹具 `t815-range-order.test.ts`（禁用复原 ⇒ 2 红）· `taskEntityToRecord` 去掉 `writesTasks` 门控改无条件扫（converter 写 `null` ⇒ 1 红）· ADR 偏离 7 重写并列剩余逃逸面 ①–⑤。门禁：501 文件/4054 例/0 红 · `vp check` 0 error/1660 文件 · 六守卫 rc=0 · 移动端 0 行 · 定点 112 文件/820 例 0 红。深页：`page=2` 565ms（快）、`page=20` 712–750ms（改前 20845ms）。
- **环境问题（2026-12-03，已确认真实）**：本机 **22 端口被远端关闭**（`Connection closed by 20.6.7.17 port 22`），`git push/fetch origin` 直接失败；rd-infra 与 qa 均改用 `ssh://git@ssh.github.com:443/...` 完成推送，**均未改 git config**。⇒ 本批后续 fetch/push 均需走 443 显式 URL；根治（`~/.ssh/config` 加 `Host github.com` 的 `Port 443`/`HostName ssh.github.com`）属用户环境，待其拍板。
- **快验**：`T816` qa（✅ 回执 done(full)，`786b1a04`）= **PASS**。F7：`offset=100` 快路径 574ms / `offset=200` 整读 766ms / **page=20 20845→806ms**（0.90 vs 同批 pre）/ `limit=1000&page=1` 不误伤（mat=1000）/ 7 形态 ids 全等。F8：禁用复原 ⇒ 2 红、旧同序死断言已整块删（−24 行）。F9-①：converter 写 `null` ⇒ 1 红、**门控回潮变异 ⇒ 1 红**。ADR 7/8 措辞与 T814 V1–V5/V7 一一对应、无夸大。越界：`ce92f554..d7fa93a1` 5 文件，v6 零改动。**新发现**：`F11`（P2）AC1 固定 800ms 墙钟在 112 worker 并行下 flaky（813 红 / 重跑绿 / 单文件 333ms）· `F12`（P3）converter 定位器靠正则，重构即静默 no-op。
- **合并前收口**：`T817` rd-infra（✅ 回执 done(full)，`02923ee9`，2 测试文件 /+14−3，实现零改动）——AC1 固定 800ms 断言删除改 `console.info`（保留 mat=100 / decrypt=200 / count=1 / ids 全等 / total）· 新增定位器自检（改名 ⇒ 1 红/5）· `persistence-local` 连跑 3 次 31 文件/225 例/0 红（32.19/32.58/32.84s）· 全仓 501 文件/4055 例/0 红（两次）· `vp check` 0 error/1660 文件 · 六守卫 rc=0 · 移动端 0 行。
- **单点确认**：`T818` qa（✅ 回执 done(full)，`2f00017e`）= **PASS** —— F11 去 flaky：包跑 3×（31/225/0 红）+ 两包 112 文件场景 2×（821 例 0 红）；AC1 已无 `toBeLessThan` 毫秒断言，结构判据全在。F12：QA 自造变异（落点改为 `export async function` 体 / 锚点改名）均精准红且 reason 指向定位器，还原 5/5 绿。全仓 501 文件/4055 例/0 红。QA 判断合并后**无需** main 侧冒烟（squash 内容 = `02923ee9`，已全仓验过）。
- **PM 裁定**：F3/F4 **不另立 Issue**（同属本任务实现面，折进 `T813`）；F5（decrypt/wall 单独不可杀）与 F6（AC12 字面口径）记 P3 挂账，不返工。
- **`T813` 口径问答（2026-12-03，已回复 rd-infra）**：① 大窗口阈值（`offset+limit ≤ 2 万`走 `count()+分页`，否则全读）**有条件同意** —— 须写进 ADR 偏离（并注明取自 fake-indexeddb、浏览器原生 `count` 更便宜）+ 分支选择用例证两分支真走到 + 禁双付。② 路由顺序同意，已核 **v6 单值索引齐备（`parentTaskId/projectId/state/starMarkAt/givenUpAt/deletedAt`）⇒ 不需 v7**；交付须给实测候选行数（项目≈9000 / state≈15334）与 wall。③ F4 守卫**接受唯一豁免**（`*Entity` 类型）但**`taskEntityToRecord` 函数体内零豁免**（否则自证循环）；做不到则改用 `putWithSyncBase` 落库前形状断言，需说明取舍。④ 索引键序→主键序复原须配顺序断言用例。
- **PR/Issue 状态**：PR #418 **draft / MERGEABLE / CI 双绿**（待授权合并）· **Issue #376 待合并后关闭**。
- **✅ 用户拍板（2026-12-03）**：批准按 `feat` 全通道开工，**含 Dexie v6 迁移**（归一改写本地全量任务行属不可逆动作，已经 `ask-me` 闸门）。
- **✅ `T810` qa 接缝确认（2026-12-03）**：接缝 = **S1**（`list()` 公开契约 + fake-indexeddb 用例；不加上层接缝）· 迁移对账可做（等价法—— `persistence-sync/__tests__/t697-ac5-migration.test.ts`）· **必须连带 `persistence-sync` 1 条读+回写用例**（`sync-compare.ts:40` / `sync-normalize.ts:50` 逐字段 `JSON.stringify` 比 ⇒ `''` vs `null` 会造假冲突/回声写）· `limit=50000` 两者都要、主判据结构性。已折进 PRD AC7 / AC10 / AC11。
- **✅ `T809` arch 回执（done(full)，2026-12-03）**：方案可行且**仓储契约不改**，但第 8 条判定 = **需加复合索引迁移（Dexie v6）** ⇒ 按开工卡约定本任务**升 `feat` 全通道**。产物（untracked，仅落盘未提交）：`docs/adr/2026-12-03-376-task-list-index-pushdown.md`（57 行）+ `docs/reports/376-arch-review.md`（42 行，8 问全答 / 五形态判据 / 变异映射 / 迁移路径）。
- **根因更正（PM 采纳并回写 Issue）**：`encrypt` 已是 `plain:` 直通 ⇒ 解密只 49ms，真瓶颈是**整表读取 687ms**；旧「整表解密」口径作废。Issue #376 标题已改，并补根因更正评论。
- **实测（`T809`，main `074db0b8`，5 万行 5 次中位）**：基线 `limit=100` = 753ms（读 687 + 解密/实体 49 + 排序 26）· 原型 post：默认组合 310ms（2.4×）/ 项目视图 33ms / 垃圾桶 30ms / `limit=50000` 727ms / 内容过滤 717–730ms。目标值：CI ≤400ms + 结构性判据（读取 100 / 实体构造 100 / 解密 ≤200）。
- **PRD**：`docs/prds/2026-12-03-task-list-index-pushdown.md`（9 模块 /128 行 / AC1–AC14 五覆盖 / RICE 3.6 / 接缝已 QA 确认）。
- **在制**：`T815` rd-infra 小返工中（F7/F8/F9-①，`ce92f554` 之上一笔）；修完 `T816` qa 快验 → 授权 rd-infra squash 合并 → PM 关 Issue #376 + 归档。
- **`T813` 回执 = done(full)（`0f5e45f4`）**：4 文件 /+518−86。F1/F2 整候选回落 `where('userId')` + `toArray().length` 算 total（默认快路径保留 `count()`，`PAGED_WINDOW_MAX=20000`）· F3 路由改前缀索引优先 · F4 守卫升级为「值表达式」判据。13 形态全部 `post ≤ pre×1.1`（B=1.03）· A `mat=100`/`decrypt=200`/293ms。门禁 500 文件/4050 例/0 红 · 六守卫 rc=0 · 移动端 0 行。**PM 复核**：`git show` 读过 diff 关键路径；`applyTaskFilters` 首行 `r.userId === this.userId` ⇒ 前缀索引跨用户行不漏（mat 10200→9000 即此）；PR #418 CI 双绿（run 47086395615）。
- **环境自检**：2026-12-03 `nao-fleet.sh check` exit 0（`files=99`；warn-only 3 条：缺「批次索引」表 / PR 模板缺「调用点清单」字段 / 生效后端 app）。
- **Issue 同步**：派发节点已评论 `#376`（通道判定 + 复现 + 回退 + 分支归属）。

<a id="batch-354"></a>

## 354 · 2026-11-20 全仓体检治理批（已合并 `8f564ab5`）

**🔧 2026-11-20 全仓体检治理批（维护型 · Issue #354）** — 分支 `chore/2026-11-20-audit-governance`（自 `origin/main` `787b301b`，已并入机制 bump `e579d9de`）；体检报告 `docs/reports/2026-11-20-project-audit.md`。

- **范围**：AC1–AC2 锁 Node 版本（P1：Node 26 会产生 95 文件 / 597 例假红，Node 24 为 0 红）· AC3 删 10 个未使用依赖 · AC4 死组件 `apps/web/src/components/app/aside/**` 收口（两个测试先改挂 `aside-v2` 再删）· AC5 死配置 `VITE_SHOW_UNIMPLEMENTED_FEATURES` · AC6 root `workspaces` 遗留字段 · AC7 调试日志清理 · AC8 门禁。
- **范围外**：`apps/web` 不声明第三方依赖（phantom dependency），改动面大，另立卡。
- **派单**：`T730` → rd-infra（AC1/AC2/AC3/AC6）· `T731` → rd-fe（AC4/AC5/AC7）。两个会话同 worktree，各自 pathspec 提交、禁止全仓测试并发。
- **PM 已落**：`067206b4`→ 重做为 `4a31b686`（AGENTS.md 机制 pin/角色卡对齐 0.26.0 + 缺陷池 11 条状态回写 + 台账粘贴残留修复）· `0cba2044`（`DESIGN.md` 字段标签路径）· 体检报告 + 台账归档 + 本文件精简。
- **✅ 派单全部回执（2026-11-20）**：`T730` rd-infra（`756a4b78` 锁 Node 24.20.0 + 删 10 死依赖 + 删 npm `workspaces` 遗留字段 · `05af32cb` localStorage 兜底改「继承 `Storage.prototype`」（保住全仓 8 个 `vi.spyOn(Storage.prototype, …)` 判据）· `b7c0d0c0` 删 `pnpm-workspace.yaml` 死豁免）· `T731` rd-fe（`a2a1b95d` 删死组件/死配置/调试日志 · `5456da0f` `to` 判据升级为 props 级 · `5f4d66d9` 修回被带走的 float-aside 全局规则 · `8d5e1b09` 该规则的源级守卫）。
- **`T732` qa 独立复验 = 有条件 PASS（`7476e1e0`）**：逐 AC 成立；**独立证伪出新 P2** —— 删 `float-aside.vue` 连带删掉一条仍被 2 个抽屉使用的全局 CSS（构建产物 A/B：web/desktop `nue-drawer--float-aside` 命中 1 → 0）⇒ 已由 `5f4d66d9` 修回、`8d5e1b09` 加守卫（3 条断言各做过变异，全红）。另登记 `DEF-163`（移动端 JSDoc 悬空引用，红线待授权）· `DEF-164`（`engines` 无强制力，PM 裁定维持现状挂账）。
- **🎯 批末门禁（PM 亲自跑，node 24.20.0，工作区 0）**：`vp test --run` **451 文件 / 3494 例 / 3488 通过 / 6 跳过 / 0 红**（EXIT=0）· `vp check` **1989 文件格式 OK · 1583 文件 0 error** · 五守卫 rc=0 · `webapp build` rc=0 与 `desktop:build` rc=0（两端产物 `nue-drawer--float-aside` 各命中 **1**）· 移动端红线 **0 行**。
- **✅ 工程治理批已合并（2026-11-20）**：PR **#355 MERGED** ⇒ squash **`8f564ab5`**（`787b301b..origin/main` = 1、Issue **#354 CLOSED**、CI `check` + `test` 双绿、远端分支已删）；**qa `T732` = 有条件 PASS 且条件已闭环**（`P2 closed`）。发版决策待用户（建议 PATCH `v1.20.3`）。

<a id="batch-hist-1120"></a>

## 2026-11-20 ~ 12-02 历史批次（一之二 ~ 一之一五）

## 一之二、2026-11-20 追加：桌面端打包产物残留源码注释（用户实报）

- **现象**：`apps/web/dist` 与 `apps/desktop/out/renderer` 的注释为 **0**，但 **`out/main/index.js`（492 行未压缩）与 `out/preload/index.js`（45 行）注释原样保留**，含内部编号 `R5/R13/T654` 与测试文件名 ⇒ electron-builder 打进 asar 后可直接读到。
- **根因**：`apps/desktop/electron.vite.config.ts` 只给 `renderer` 配了 terser，`main` / `preload` 两段**没有 `build` 配置**。
- **修复（分支 `fix/desktop-dist-comments` · 2 提交）**：`f9fc66b9` 给 main/preload 补 `minify: terser` + `compress:false / mangle:false / format:{comments:false, beautify:true}`（**beautify 是 rd-infra 的增补**：terser 即使不压缩也会重排成单行 ⇒ 崩溃栈退化成 `:1:col`；+4.5KB 换行号可读，PM 采纳）· `c201f0e3` 加两层守卫（`apps/desktop/src/__tests__/dist-comments-config.test.ts` 真读配置对象断言 + `scripts/guard-dist-comments.mjs` 扫产物，接在 `desktop:build` 之后）。
- **运行性证据（不是「构建 rc=0」）**：用 `scripts/electron-smoke/lib/cdp.mjs` 直连**构建产物**启动 —— 窗口存活 → `window.desktopAPI` 10 键、`ipcRenderer`/`require` 未泄漏 → IPC 往返 `getShellStatus()` / `setTrayTooltip()` → 可见性通道回放 → `quit()` 优雅退出；console error 0。
- **PM 复验**：`desktop:build`（含守卫）rc=0（116 产物、注释 9 条全为打包器标注/第三方 banner、无中文注释、无内部编号）· `vp check` 1990 格式 OK / 1585 文件 0 error · `vp test --run apps/desktop` 21 文件 / 189 例 0 红 · 变异（`format.comments:true` 重建）守卫 **exit 1** ⇒ 判据有牙。
- **口径提醒**：`desktop:build` 现在「构建 + 守卫」两段，rc=0 不再等价于「仅仅编译通过」；`.github/workflows/**` 未动。
- **✅ 产物注释修复已合并（2026-11-20）**：PR **#356 MERGED** ⇒ squash **`1fad3ff4`**（CI `check` + `test` 双绿、分支已删）。

## 一之三、`v1.20.3` 发版（PATCH · ✅ 已发布 2026-11-20）

- **范围**：两批合并后的事实（工程治理 PR #355 `8f564ab5` + 产物注释 PR #356 `1fad3ff4`）；用户 2026-11-20「发」= 授权发版。
- **已闭环（2026-11-20 实核）**：发版 PR **#357** ⇒ squash **`7cd26fb5`** · 注解 tag `v1.20.3` 指向该合并提交 · Release 已发布（8 产物含三份 `latest*.yml`）。

## 一之四、桌面端应用内自我更新（`feat` · ✅ 已合并 2026-11-22 · Issue #358）

- **需求**：Desktop 端内置「检查更新 + 立即更新」（用户 2026-11-20 提出；5 项澄清已答：Linux/Windows 原地更新 · macOS 与 deb 降级下载页 · 启动静默检查 + 手动入口 · 下载完提示重启/稍后 · 未同步改动需护栏）。
- **PRD**：`docs/prds/2026-11-20-desktop-self-update.md`（AC1–AC13 · RICE ≈0.29 · Must）。**分支** `feat/358-desktop-self-update`（自 `origin/main` `7cd26fb5`）。
- **开工确认（用户 2026-11-20）**：按卡开工 · arch 与 uiux 并行 · 设计稿验收模型 = **A 用户本人确认** · 范围**全量照 PRD**（含启动静默检查与侧栏弱提示）。
- **回执**：`T733` arch **done** `4a4d26ac` ⇒ `docs/adr/2026-11-20-desktop-self-update.md`（选官方 `electron-updater` 6.x + GitHub Releases 唯一源；构建/CI **本期不改**；平台矩阵 = 纯环境判定；护栏复用既有 `useSyncStatus()`；`autoDownload` / `autoInstallOnAppQuit` = false；坏包 = 撤资产 + 发更高 PATCH；`T733b` `fc64c6c0` 补 QA 六条可测性前置，**全部可满足**）· `T735` qa **done** ⇒ 接缝定稿 = **2 主接缝 + 1 轮一次性证据（不进 CI）** + 6 条可测性前置（已写入 PRD §七）· `T734` uiux **done**（`74094eb9`…`67a97f69`）：设计稿 73 行 + 双语文案 88 行 + `docs/designs/README.md` 索引，Penpot 9 画板（仓外）；AC1–AC13 逐条落点给出、AC12 一处受控偏离已自报。
- **用户设计稿验收（2026-11-20）＝ 通过**（模型 A）：Shadcn 桌面密度照旧、**按钮 30px 保留**、护栏取**文案 A（软提示）**。
- **三项遗留裁决（PM，2026-11-20）**：① AC12 `LoadingError` 仅 `checking` 用，`idle`/`failed` 走 DESIGN §4.1「动作级内联」⇒ **受控偏离采纳**，但须在 `DESIGN.md` §4.1 登记；② 30px **只在本块登记例外**（不改 §3 全局口径、不推全仓 30px），须在 `DESIGN.md` §3 已登记例外段补一行；③ 护栏文案事实已由 arch `T733c` 读码给出 ⇒ **队列跨重启保留**（Dexie `nao-todo-desktop.syncQueue`，冷启动 `syncService.start()`→`pushAllInner()`→`syncTracker.listDirty()` 重推），但 **`failedCount` 是内存态、重启清零** ⇒ 护栏判据必须用「队列非空」，⛔ 不得用 `failedCount`；文案 A 维持且禁「失败」措辞。
- **RD 派单（2026-11-20）**：`T736` rd-infra（主进程 electron 零依赖内核 + 五端口 + `resolveInstallMode` 纯函数 + preload 契约 + `electron-updater` 依赖；契约先落并通知 rd-fe；PR owner + Draft PR）· `T737` rd-fe（`data-panel` 版本行升级为卡 + `use-desktop-updater` 独立 hook + 卡 A + 侧栏 6px 弱提示 + i18n 双键）。Reviewer = qa。
- **RD 交付（2026-11-21）**：`T736` rd-infra（`84348874` 契约 · `f01d17a3` 内核五端口 + 八态 + adapter + preload · `d9dae92d` 惰性加载 · `354c9342` 装配去 electron · `0b3dd20f` 三条硬约束静态守卫）· `T737` rd-fe（`f3f3d939` 面板/hook/卡 A/弱提示/i18n · `415d8e35` 删死键）· **PR #359**（Draft，base main，46 文件）。
- **qa 独立复验（`T738`，`docs/reports/358-qa-report.md`）＝ 有条件 PASS**：全仓 464 文件 / 3662 例 / 0 红；15 个变异 14 杀 1 存活 ⇒ 4 项缺陷（QA-01 P2 判据缺维度 · QA-02 P3 注释过度承诺 · QA-03 P3 下载失败无 reason · QA-04 P3 adapter 零用例）。
- **缺陷闭环**：`T739` rd-fe `0b8d4d7a`（QA-01 补断言 + 反向对照，变异 1 红 40 绿）· `T740` rd-infra `026314d3`（QA-02 仅改注释 · QA-03 补 reason + 真实网络栈超时码 · QA-04 adapter 入库 28 例；三次变异 11/1/1 红）。
- **qa 复签中断（如实记）**：`T741` 三轮均被模型网络 `ECONNREFUSED` 打断（非任务问题）；缺交的 `358-qa-cases.md` 已由该轮写入并入库，缺陷编号 `DEF-01…04` → `QA-01…04`（避免与缺陷池撞名），末次机械复核由 PM 执行并在报告 §一 末如实标注（**qa 未复签**）。
- **批末门禁（PM 亲跑，`026314d3` 之后，独占无并发）**：`vp test --run` **465 文件 / 3692 例 / 3686 通过 / 6 跳过 / 0 红**（317.84s）· `vp check` 2022 文件格式 pass + 1609 文件 0 error · 五守卫 rc=0 · `webapp build` 17.44s rc=0 · `desktop:build` 19.59s rc=0（116 产物过注释守卫）· 移动端红线 **0 行**。
- **用户走查第一轮（2026-11-21）＝ 三条实报**：① 「关于与更新」标签/卡片比同面板其它行**左移 12px**（根因：`sd-row`/`sd-group__head` 带 `--nue-padding-sm`，新块未带）② 界面出现 `APPIMAGE env is not defined, current application is not an AppImage` 这类更新器原文 ③ 检查失败不该让用户「重试」，应引导下载页。
- **三条修复**：`T742` rd-fe `39a62102`（对齐：真实 Chromium 量 `rectLeft` 40/40/40，窄档 12/12/12，delta 0）· `T743` uiux `db696841`（稿 v3：对齐基准/`failed` 去重试/新增 `unsupported` 态 + 指出 `resolveInstallMode` 判定顺序 bug）· `T744` rd-infra `9b27e05e`（降级形态**零请求**（`checker.check` 调用数 0 有断言）· 状态载荷只留原因码、日志改脱敏摘要（原文含 `APPIMAGE`/路径/主机名零命中）· 判定先 `isPackaged` ⇒ `dev` · 变异 3 红 / 5 红）· `T745` rd-fe `1bf6e692`（渲染第九态 `unsupported` · `failed` 删行内「重试」、`打开下载页` 升 primary、R1 仍可点 · 变异 3 红 / 2 红）。PRD 同步：AC4 改、新增 AC4b / AC9b（`7598700c`）。
- **第二轮批末门禁（PM 亲跑 `1bf6e692`，独占无并发）**：`vp test --run` **465 文件 / 3708 例 / 3702 通过 / 6 跳过 / 0 红**（435s）· `vp check` 2022 文件格式 pass + 1609 文件 0 error · 五守卫 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0（116 产物过注释守卫）· 移动端红线 **0 行**。
- **用户走查第二轮（2026-11-21）＝ 观感否决**：原话「还是很难看，不符合当前项目的风格」，点名参照**任务列表主视图**。诊断 = v3 自造了第三套盒子（1px 边框 + radius 8 + 卡内定高 + 自定义标签），而项目行语言是「有底色块 + 悬停描边 / 平铺行」。
- **v4 设计稿 + 重写**：`T746` uiux `26503e02`/`2f5d5d96`（组头 + 两条有底色行，逐字对齐 `.nue-div--todo-list-main__row` 的 `--small` 变体；控件回 `nue-button` 36px，**30px 例外撤回**（`DESIGN.md` §3 同步撤登记）；灰底对比度全部重算：`success-100` 5.29 · hint `-700` 6.77 · 轨 `-500` 3.16）· `T747` rd-fe `eaed4fcb`（**重写**而非修补：删盒式卡整套、行 40 最小高/`-100` 底/6px 圆角/hover 描边、整行不可点；真实 Chromium 实测 行高 56、按钮 36、`rectLeft` 与同步行同 28、窄屏 8/3）。B 备选方案 = 删行底色/圆角/内边距三条声明（用户走查时定）。
- **walkthrough 基建**：`T748` rd-infra `27e787dc`（开发态假更新源：`isPackaged === false` **且** `NAO_UPDATE_FAKE_FEED` 非空才生效，值为 JSON 配置绝对路径，每次点击重读 ⇒ 改文件即切场景；生产不生效有断言：端口对象同一性 + 配置文件零次读取 + 删守卫即 2 例红）。两处诚实偏离：① 假源把 env 报成「已打包 + win32」，否则 AC4b 前置 gate 恒 `unsupported`、其余八态物理不可达 ② `just-updated` 由「假安装后按真实重启语义重建内核」达成（生产路径不可达，`fake` 恒 `false`）。
- **第三轮批末门禁（PM 亲跑 `27e787dc`，独占无并发）**：`vp test --run` **466 文件 / 3744 例 / 3738 通过 / 6 跳过 / 0 红**（348.67s）· `vp check` 2024 文件格式 pass + 1611 文件 0 error · 五守卫 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0 · 移动端红线 **0 行**。
- **✅ 已合并（2026-11-22）**：用户「所有走查通过」⇒ PR **#359** MERGED ⇒ squash **`3fea8458`**（`wip(` 残留 body/`subject` 各 0 · 远端分支已删 · Issue #358 CLOSED）。合并时 GitHub 报过一次 504，重试同一命令后落库（RD 如实记录）。
- **发布决策（用户 2026-11-22）：随下一个 PR 发，本批不单独发 `v1.21.0`**（台账更新随下个任务 PR 的首个文档提交带走）。发版检查项仍为：tag = `package.json` = `latest*.yml` 三者一致。
- **转办（QA 提出）**：Electron E2E 基建（Playwright / `_electron`）本期不建 ⇒ 进待派发队列（Owner：待定）；Windows 原地更新与 macOS 分支人工验收属已接受风险（PRD §八）。

## 一之五、设置面板改版（`feat` · ✅ 已合并 2026-11-22 · Issue #360 · PR #362）

- **需求**：用户 2026-11-22 走查四条 —— 左栏激活态去竖线改导航链接观感 · 账户删「更多信息」把注册时间归位、待注销时间迁危险区 · 密码修改升常驻分区且更明显 · 对话框内 padding/gap 全量治理 + `DESIGN.md` 补元素设计口径。
- **澄清（用户已答）**：左栏**只要视觉**（不动路由/URL）· 密码为账户内常驻分区（非第五分类）· 间距范围 = 对话框内全部模块 + `DESIGN.md` 口径 · 注册时间放身份区第三行 · 待注销时间进危险区。
- **PRD**：`docs/prds/2026-11-22-settings-polish.md`（AC1–AC12 + 附录 A 四项 PM 裁决：控件按组件档 36px 分层口径 / 密码块静止边框 1.36 属装饰可接受 / 左栏采用 A 方案 `nue-link--route` 四态 / 危险区间距 68→24）。**分支** `feat/360-settings-polish`（**叠在 #358 之上**，用户选 B；#358 合并后改指 main）。
- **设计（`T749` uiux `b03da9fe`）**：左栏四态 / 账户信息归位 / 密码常驻分区（`.sd-permission-notice` 三件套）/ 间距台阶 L0–L6（点名删 4 处双层内边距）/ `DESIGN.md` §4.9 增补草案（PM 已审定）；另附 copy 与画板指令（**未实际出图**，无绘图 MCP）。
- **文档归位（PM）**：uiux 原把 360 稿落在 #358 分支（跨需求混提）⇒ #358 上 revert（`c1e83642`），`feat/360-settings-polish` 重建并落 PRD + 三稿（`4820afc4`，因 README 冲突改用 reset+取文件而非硬解）。
- **实现（`T750` rd-fe）**：`1626cd9a`（四件事全落：左栏删 `inset 2px 0 0` 复用 `nue-link--route` 四态且 a11y 逐字未改 · 账户删 `UserInfoViewer`（全仓+移动端 0 引用，清理组件目录/barrel/3 个 locale 键）· 密码删折叠改常驻分区 · L0–L6 单处定义并删 5 类字面值）+ `a9973cd7`（`DESIGN.md` §4.9 + §8 一行，只加不改）。
- **门禁**：受影响面 36 文件 / 349 例 / 0 红；`presentation-identity` 11 文件 / 58 例 / 0 红；**全仓（PM 亲跑）466 文件 / 3772 例 / 3766 通过 / 6 跳过 / 0 红**（第二次；首次出现 **1 红但用例名未捕获**，随后两次全绿 + 受影响面 3 连绿 ⇒ 记疑似 flake，未定位，随 PR 观察）· `vp check` 0 error · 五守卫 rc=0 · `webapp build` rc=0 · 移动端红线 0 行。
- **PR**：#361（Draft，base 暂指 `feat/358-desktop-self-update`，待 #358 合并后改指 main）。
- **用户第二轮两条（2026-11-22）**：① 「登录设备」也算一个分区、每区需要副标题 ② 密码分区**不要背景色**。`T751` uiux `64b37687`（账户四分区 + 3 个新副标题键 zh/en；密码走 B 方案：删 padding/圆角/`-100` 底 + label `-700` 覆写，区分由组头字阶 + 24px 间距承担；回退路径写死）· `T752` rd-fe `b2f2f18f`（四分区落地 + `session-manager` 组件内同名小标题移除（移动端 0 引用）+ 密码表单左缘回同线、窄屏 +24px；几何实测四组头左缘 36/36/36/36、密码表单 Δ0.00px）。
- **测试卫生事故与修复（如实记录）**：`T752` 把 743 行几何探针写成了入库测试文件（`import 'node:child_process'` + spawn Chromium）⇒ ① 违反「探针放 `/tmp`」纪律 ② `@types/node` 被拉进 `apps/web` program ⇒ 全局 `setTimeout` 变 `NodeJS.Timeout` ⇒ 全仓 `vp check` **rc=1**（报在无关的番茄文件 `use-task-panel.ts:84`）。PM 用「切分支对照」定位到本分支引入 ⇒ `T753` rd-fe `402a54d8` 删除探针、判据迁到 jsdom 用例（`t752-account-sections.test.ts` 10→11 例，变异有牙），**全仓 `vp check` 回 rc=0**（2029 文件格式 pass / 1612 文件 0 error）。
- **批末门禁（PM 亲跑 `402a54d8`）**：`vp test --run` **469 文件 / 3789 例 / 3782 通过 / 6 跳过 / 1 红** —— 红点 = `persistence-sync/__tests__/t706-qa-prune-cap-probe.test.ts`（审计裁切限幅，**与本需求无关**；单文件连跑 5 次全绿 6/6 ⇒ 判为负载相关 flake，记缺陷池观察）· `vp check` rc=0 · 五守卫 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0 · 移动端红线 0 行。
- **用户第三/四轮走查（2026-11-22）**：① 更设备「刷新」移到分区标题后 ② 危险区两按钮收进一个 `nue-div` 改 `nue-button` 水平排列 ⇒ `T754` rd-fe `87ffc494`（`defineExpose({refresh})` 暴露已节流版本 + 函数 ref 转发，包内不反向依赖面板；危险区两动作改库原生 `destructive`/`primary`，手写 `.sd-danger-row` 三套态删除；变异 3 红 / 4 红，含「空列表夹具漏杀 → 改两台设备夹具才杀掉」的自纠）。
- **✅ 已合并（2026-11-22）**：PR #361 因 base 分支随 #358 合并被删而**自动关闭且无法 reopen** ⇒ 把分支 rebase 到新 main（`git rebase --onto origin/main c1e83642`，9 提交干净落地、只留 #360 的 28 文件）、强推、新开 PR **#362**（base main）⇒ squash **`596d1b7f`**（`wip(` 各 0 · 远端分支已删 · Issue #360 CLOSED）。
- **发布决策（同 #358）：随下一个 PR 发**。

## 一之六、`v1.21.0` 发版（MINOR · ✅ 已发布 2026-11-22）

- **范围**：`3fea8458`（#358 应用内自我更新）+ `596d1b7f`（#360 设置面板改版）。用户 2026-11-22 先定「随下个 PR 发」，随后改口「还是发版吧」⇒ 本批直接发 MINOR。
- **分支** `nao/release-v1.21.0`：版本 root / `apps/web` / `apps/desktop` `1.20.3 → 1.21.0`；`CHANGELOG.md` + `docs/releases/v1.21.0.md`（C 端说人话；内部术语全部下沉「技术细节」段）；`packages/*` 有源码改动（`shared` 文案键 / `presentation-identity` 组件）按近批惯例**不单独 bump**。
- **待办**：PR → RD 合并 → 注解 tag `v1.21.0` 指向 main 合并提交 → 推送触发打包 → Release（正文与 `docs/releases/v1.21.0.md` 归一化逐字一致）→ **8 产物 + 三份 `latest*.yml` 实核 + 硬校验 tag = `package.json` = `latest*.yml` 三者一致**。
- **已发布事实（2026-11-22 实核）**：发版 PR **#363** ⇒ squash **`7e401ae2`** · 注解 tag `v1.21.0` 指向该提交 · 打包 run `45013552854` 四 job 全绿 · Release 已发布（非 draft / 非 prerelease）· **8 产物齐** + 三份 `latest*.yml` 的 `version` 均 = `1.21.0`（`path` 分别指向 x64.exe / arm64-mac.zip / x86_64.AppImage）· **三处版本一致性硬校验通过**：tag `v1.21.0` = root/web/desktop `package.json` `1.21.0` = `latest*.yml` `1.21.0` · Release 正文与 `docs/releases/v1.21.0.md` 归一化**逐字一致**（2470/2470）· Issue #358 / #360 CLOSED。
- **本批遗留（下批处理）**：① `t706-qa-prune-cap-probe` 负载 flake（未定位，单跑 5 次全绿）② 发版三版本一致校验目前只有人工清单、无自动化（加进 `release.yaml` 需 `gh` token 具备 `workflow` scope）。

## 一之七、命令面板 / 任务归档 / 搜索翻新 / 工程守卫批（`feat` · ✅ 已合并 2026-11-23）

- **范围**：Issue #371 命令面板与快捷键帮助 · #372 任务级归档 · #373 搜索翻新 · #378 死代码与 README 口径 · #380 发版硬校验进 CI · #382 DEF-160 提交范围预检。另 #370（同类定时器）**排查结案无改动**（`preference-sync` 有清理入口且被调用；`sync-service` 三定时器实例级、机制不叠加；结论与约定见 issue 评论）。
- **合并**：`b570cd5e`(#371) · `829cd29c`(#372) · `bb724654`(#373) · `bade26ef`(#378) · `1313095d`(#380) · `4187f4ba`(#382)；均 squash、`wip(` 残留 0、远端分支已删、Issue CLOSED。
- **关键证据**：
    - #373 搜索 5 万条 **35.8s → 数据就绪 ~0.9s**（repo.list 758 · VO 77 · store 15 · 过滤 16 · 计数排序 31）；内存 +25.8MB ≈ 541B/条；**只绕开未治本**（仓储 `list()` 与 limit 无关地整表解密）⇒ 已开 **#376**。
    - #371 判据：面板/帮助**全部由注册表派生**；变异（去掉 `hidden` / 帮助改手写）均红；删死命令 `app.modal.close` 后零引用。
    - #372 口径冲突裁定 **A**：`archive` 清单归档时硬拒、`unarchive` 语义零改动（保留 ADR §15.1 逃生口），既有两个 unarchive 用例未被修改。
    - #380 workflow 步骤已进主干（release job 第 178 行）；`workflow` scope 已由用户授权。
    - #382 `guard:commit-scope` 真实仓库三场景：干净 rc=0 / 未暂存 rc=1 点名 / 未跟踪仅提示。
- **用户走查**：本批视觉/真机走查项已随各 PR 的 body 列明（面板观感、mac 键面、窄屏、归档只读态、搜索手感），**W1–W5 五项已于 2026-11-24 由用户走查通过**（Linux `Ctrl` 键面实看通过；mac 真机待验 —— `detectPlatform` 映射有单测覆盖，结构性已测）。
- **发布**：本批随 `v1.22.0`（MINOR）发布（见 §一之八）。
- **未关闭 Issue**：#376（仓储读取性能根因，P2）· #384（Actions v4 → v5，Node 20 弃用警告，用户已同意开单）。

## 一之八、`v1.22.0` 发版（MINOR · ✅ 已发布 2026-11-23）

- **分支** `nao/release-v1.22.0`：root / `apps/web` / `apps/desktop` `1.21.0 → 1.22.0`；`CHANGELOG.md` + `docs/releases/v1.22.0.md`；`packages/*` 有源码改动按近批惯例不单独 bump。
- **已用新闸门自证**：`node scripts/verify-release-versions.mjs v1.22.0` ⇒ 5 项 PASS / rc=0。
- **发版链路小事故与修复（如实记录）**：首次 tag 指向 `297f8182`（旧 workflow）⇒ 三个平台打包全绿，但 `release` job 的**新增校验步把发版拦下** —— 原因是我把 `actions/checkout`（默认 `clean: true`）放在 `download-artifact` **之后**，它把未跟踪的 `artifacts/` 删了 ⇒ 脚本报「--assets 目录不存在」。修复 = checkout 提前 + download 加 `merge-multiple: true`（PR #386 ⇒ `92eb163c`）；**另需知**：我误把 #386 当成 issue 写了 `Closes #386`，实际 #386 就是该 PR 自身（GitHub issue/PR 同号），无 issue 被关闭，RD 当场指出。
- **✅ 已发布事实（2026-11-23 实核）**：发版 PR **#385** ⇒ squash **`297f8182`**；tag `v1.22.0` 因上述修复**重打**并指向 **`92eb163c`**（含同版本应用代码 + 修复后 workflow）；打包 run `45181660676` 四 job 全绿；**新增 CI 闸门首次实战通过**（8 条 PASS：三处顶层 version / 与 tag 一致 / 三份 `latest*.yml`）；Release 已发布（非 draft / 非 prerelease）· **8 产物齐** · Release 正文与 `docs/releases/v1.22.0.md` 归一化**逐字一致（2779/2779）**。
- **本批遗留**：① #376 仓储 `list()` 整表解密（P2 根因，未修）② #384 Actions v4 → v5（Node 20 弃用警告，已开单）③ `DEF-160` 上游根因（现已有 `guard:commit-scope` 可执行防线）④ 用户视觉/真机走查（命令面板观感、mac 键面、窄屏、归档只读态、搜索手感）**W1–W5 已于 2026-11-24 走查通过**（Linux `Ctrl` 键面实看通过；mac 真机待验 —— `detectPlatform` 映射有单测覆盖，结构性已测）。

## 一之九、工程基座：Actions 升级（`chore` · ✅ 已合并 2026-11-23 · Issue #384）

- **范围**：`.github/workflows/**` 共 **11 处** `uses:` 升到最新主版本（PM 派单原写「7 处」是错的，RD 当场纠正）：`checkout` v4→**v7** ×5 · `setup-node` v4→**v7** ×4 · `upload-artifact` v4→**v7** · `download-artifact` v4→**v8** · `action-gh-release` v2→**v3**。
- **破坏性变更结论**：逐 action 读 release notes + 目标 tag 的 `action.yml` ⇒ **无一项需要改 `with:`**，diff 只有 11 行版本号。关键点：`checkout` 的 `clean: true` 默认**未变**（「checkout 必须在 download 之前」的既有约束照旧）；`setup-node` v6 起自动缓存收窄到仅 npm ⇒ 本仓 pnpm 行为同 v4；`download-artifact` v5 的「按 ID 下载路径变化」不适用（本仓走全量 + `merge-multiple: true`，v8 仍支持）。
- **合并**：PR #387 ⇒ squash **`f370175f`**；`wip(` 残留 0；远端分支已删；Issue #384 CLOSED；合并后核验：无残留 `@v4`/`@v2`（0 处）、release job 五步顺序不变、`merge-multiple` 仍 1 处。
- **验证层级（如实）**：① PR 的 `check`/`test` 真跑 `checkout@v7` + `setup-node@v7` ⇒ 双绿 ② 合并后 `workflow_dispatch` 预演 run `45189093750` 三平台 build + **`upload-artifact@v7` 全 success**（release job 按设计 skip）③ **`download-artifact@v8` 与 `action-gh-release@v3` 只能等下次发版验证**（PR 已写明 + 兜底：失败则 `git revert` 该提交）。
- **顺带发现（未处理）**：GitHub 报默认分支 **94 个依赖漏洞**（3 critical / 34 high / 37 moderate / 20 low，Dependabot 口径）⇒ 建议单独开单评估，不在本单内混入。

## 一之一〇、命令面板 / 任务归档 / 搜索翻新 / 依赖安全 / 文档治理 · 合并汇总（2026-11-23 夜间）

- **合并序列（v1.22.0 之后 6 个提交）**：`f370175f` Actions 升 v7/v8/v3（#384）· `2b822069` prod 依赖安全（#388 批一）· `349be03f` prod 清零（#388 批二）· `2d71fbd8` dev 面 Batch A（#388 批三，audit 70→10 / 0 critical）· `2c480a4b` ADR 索引整篇去重（#394 / DEF-165）· `e0a137da` 变更历史单层滚动（#393 / DEF-162）。
- **依赖现状**：`pnpm audit --prod` = **0**；全量 **10**（0c/1h/8m/1l）。剩余 = `vite-plus`×5（需换工具链，已开 **#391**）· `@vitest/mocker`×2 + `vitest`×1（工具链 pin）· `glob`×1 / `minimatch`×1（跨 major、上游无解）⇒ **接受至 2026-12-31 + 转办上游**。新增 `guard:audit`（critical=0 且总数 ≤12）。
- **本批事故与处置（如实）**：① 同一 worktree 两会话交叉改动（我的 ADR 分支里出现对方的 DEF-162 文件，且 `t717` 被整文件 LF 化）⇒ 按 pathspec 只提交自己的文件，对方随后切回本分支并修正 EOL；② 我的首次「ADR 去重」用截断法会丢掉只存在于后半份的 `T696`/`T673` ⇒ 改为行并集重建 + 守卫用例。
- **待用户**：发版 `v1.22.1`（本批铜基座，PATCH）· 视觉走查五项（**W1–W5 已于 2026-11-24 通过**；Linux `Ctrl` 键面实看通过，mac 真机待验 —— `detectPlatform` 映射有单测覆盖、结构性已测）· `#391` 换工具链决策 · `#376` 仓储读取性能 A/B 两步。
- **已清（`T802`，2026-11-24）**：`DEF-27`（已并入 `DEF-30`）/ `DEF-113`（`v1.15.2` 已清理）/ `DEF-111`（✅ 已修）/ `DEF-115`、`DEF-163`（维持挂账裁定）五行经逐行核对，均已带闭环标注或裁定，不再列入待收拾。

## 一之一一、走查修复批 + `v1.22.1` / `v1.22.2` 发版（2026-11-24）

- **`v1.22.1`（PATCH · ✅ 已发布 2026-11-24）**：发版 PR **#397** ⇒ squash **`dc9083c1`**；tag `v1.22.1`；打包 run `45310975312` 四 job 全绿；**CI 闸门 8 条 PASS**；**`download-artifact@v8` + `action-gh-release@v3` 首次实战通过**（v1.22.0 时只验到 upload）；8 产物齐；Release 正文与 `docs/releases/v1.22.1.md` 归一化逐字一致（2157/2157）。
- **用户走查（v1.22.1 之后四轮）与修复**：
    - `2a6ae1bd` **走查四项**（Issue #398 / PR #399）：搜索触发器不收缩（`filter-trigger.css` 单一来源）· 归档任务只读 + 灰阶（拖拽由「条件绑定」改「始终绑定 + 处理器内早退」，原写法使拖拽整体失效、`subtasks.test.ts` 3 例红）· 变更历史左缘贴齐（DEF-162 单层滚动未回退）· 窄屏更新卡内边距（12px / 28px）。
    - `8cf5e9dc` **截止日触发器渲染中断**（PR #400）：`nue-date-picker` 输出 ISO ⇒ `Number('01T00:00:00.000Z')` = NaN ⇒ `Intl.format(Invalid Date)` 抛 `RangeError`，该函数在渲染期跑 ⇒ 整颗触发器渲染中断、宽度塌成 padding（空胶囊）。修法：`dateKeyOfIso` 输入规整 + `shortLabel` 容错回退。
    - `6a0ff245` **跨年带年份 + 面板排版**（PR #401）：两端年份不同或非当年 ⇒ 带年份（走 i18n `date.monthDay` / `date.yearMonthDay`，**不用** `Intl` 自由格式、**不复用** `relative-date-parser`（带 `HH:mm` 且相对措辞随时间漂移））；触发器上限 `18rem` + `title`；面板「标签定宽 + 控件 flex」对齐、`tabular-nums`、动作组独立 + 分隔线。
- **口径教训（PM 自查）**：门禁判据 `grep "isReadOnly ? undefined"` 写宽了 —— 命中的是 `:data-*` **属性绑定**（语义正确），真正要清的是**事件监听器条件绑定**；以后同类判据须带 `@事件=` 前缀。
- **`v1.22.2`（PATCH · ✅ 已发布 2026-11-24）**：发版 PR **#402** ⇒ squash **`d72dbefd`**（含 `#403` 面板竖排定稿 `4076b7d2`）；注解 tag `v1.22.2` 指向该合并提交；打包 run **`45342681385`** 四 job 全绿（mac / win / linux + release）；workflow 内 `verify-release-versions` PASS（tag = 三处顶层 version = 三份 `latest*.yml`）；**8 产物齐**（`latest.yml` / `latest-mac.yml` / `latest-linux.yml` + `.exe` / `.dmg` / `-mac.zip` / `.deb` / `.AppImage`）；Release 正文已按 `docs/releases/v1.22.2.md` 补齐，归一化比对**逐字一致**（唯一差异 = 源文件末尾缺换行符，正文内容相同）。批末门禁（PM 自证，合并前 HEAD 实测）：`vp check` 0 error（2077 文件格式 / 1655 文件 0 error·0 warning）· 全仓 `vp test --run` **496 文件 / 4025 例 / 4019 通过 / 6 跳过 / 0 红**（326.5s）· 六守卫 rc=0 · `release-versions` rc=0 · `webapp build` + `desktop:build` rc=0 · 移动端红线 0 行 · 合并后 `git diff d6a4372e d72dbefd` **为空**（squash 内容 = 受门禁的内容）。`packages/*` 无变化。
- **`v1.22.2` 发版链的四处操作痕迹（PM 记录）**：① 分支 `nao/release-v1.22.2` 变基到 `4076b7d2` 后 `--force-with-lease` 推送（自己的分支，main 未动）；② 提交前用 `guard:commit-scope` 查出他人两处未暂存改动会被 `vp staged` 整树 stash 卷走 ⇒ 先 `git stash push -- <两文件>`、只提交自己 3 个文件、提交后 `pop` 回（`git stash list` 现为空，无 lint-staged 残留）；③ GitHub 推送时报 **9 vulnerabilities**（1 high / 7 moderate / 1 low），与 `guard:audit`（critical=0、总数 ≤12）口径一致，属已知接受集（`vite-plus`×5 待 #391、`@vitest/mocker`+`vitest`、`glob`、`minimatch`），非本批引入；④ Release 正文需**事后补**（workflow 的 `action-gh-release` 未传 `body`，v1.22.1 同此先例）⇒ 发版流程应固化为「workflow 建 Release → PM 补正文 → 归一化比对」三步。
- **待用户**：`#376` 仓储读取性能（索引下推 + 惰性解密）· `#391` 换工具链（vite-plus 1.3.0）· 视觉走查 **W1–W5 已于 2026-11-24 通过**（Linux `Ctrl` 键面实看通过；mac 真机待验，mac 键位仅单测覆盖、结构性已测）。
- **已清（`T802`，2026-11-24）**：`DEF-27`（已并入 `DEF-30`）/ `DEF-113`（`v1.15.2` 已清理）/ `DEF-111`（✅ 已修）/ `DEF-115`、`DEF-163`（维持挂账裁定）五行经逐行核对，均已带闭环标注或裁定，不再列入待收拾。
- **`T755` rd-fe · 截止日筛选面板竖排重构（Issue #403）**：面板改为**逐值复刻任务详情面板日期选择器**（`task-date-selector`：标签缩进 / 无框控件 / 分隔线分段 / 定宽 14rem）+ 提醒设置器的开关行（文字左、开关右、整行可点）+ 左对齐「清除日期」；即时生效链路与 `data-role` 契约不变 · 门禁：`vp check` 0 error（2076 文件格式 / 1655 文件 0 error）· 搜索面 19 文件 / 239 例 / 0 红（含 T755 19 例）· Chromium 同页对照参考件 **8/8 计算值相等**（224px / 4px 0 / 8px / 4px / `rgb(153,153,153)` / 8px / 0px / none；控件 padding-left = 标签 8px、左缘同为 37px）· 三视口（1280 / 360 / 320）面板 224px、横向溢出 0 · 清除键与日历图标间距 11px · 开关行 28px 内文字左 8px / 开关右 8px · 用户视觉走查**通过**（2026-11-24，C1–C5 全过；PR #404 squash 合并 `4076b7d2`）。
- **`T802` rd-fe · 文档债回写（缺陷池 + 走查台账，零源码）**：① `DEF-111` 跑用例复核后标 **✅ 已修（Issue #274 · 2026-10-29）**，证据逐条指行号（`t575-rounds-engine.test.ts`：M=4 `:83`/`:84`/`:87` · M=1 `:112`/`:113` · M=10 `:121`/`:122`/`:127` · skip 负向 `:143`/`:152`/`:161`/`:173`/`:176`）；② `DEF-115` 补用户裁定「维持挂账，移动端不改」；③ `DEF-163` 补裁定「用户撤回授权，维持挂账（移动端红线）」，**移动端零改动**；④ 走查台账第 94/104/119/132 行回写 **W1–W5 于 2026-11-24 用户走查通过**（口径：Linux `Ctrl` 键面实看通过；mac 真机待验 —— `detectPlatform` 映射有单测覆盖、结构性已测）。门禁：`vp check` 0 error（2077 文件格式 / 1655 文件 0 error·0 warning）· `vp test --run packages/presentation/pomodoro` **12 文件 / 109 例 / 0 红**（9.0s）· 守卫 `mobile-imports` / `test-location` / `barrel-imports` / `gate-pathspec` rc=0 · 移动端红线 `git status --porcelain -- packages/presentation-react apps/mobile` = **0 行**。本批 2 个文件全为文档，零源码 / 零测试改动。

## 一之一二、工具链升级：`vite-plus` 0.2.6 → 1.3.0（Issue #391 · `T801` spike + `T805` 实现，2026-11-24）

- **决策**：用户批准升到 **1.3.0**（2026-10-16 发布，39 天浸泡）；⛔ **不升 1.7/1.8** —— 1.8.0 当日发布会被本仓 `minimumReleaseAge` 冷却窗口拦，需开 `minimumReleaseAgeExclude` 例外 = 破自己的政策。前置 = `T801` 只读 spike（四数字）+ `T804` arch 确认（可行、无阻塞）。**本批替代 §一之一〇 的「`#391` 换工具链决策」待办项。**
- **分支** `chore/391-vite-plus-1.3.0`（自 `origin/main` `b36da9fb`）· 单提交 · PR **#407**（Draft，未合并 —— 等 PM 授权）。
- **改动面（6 类，应用侧依赖版本零变化）**：① `pnpm-workspace.yaml` catalog 两行（`vite: npm:@voidzero-dev/vite-plus-core@1.3.0` / `vite-plus: 1.3.0`）+ `pnpm-lock.yaml`（仅工具链：`oxfmt 0.60.0→0.73.0` · `oxlint 1.75.0→1.88.0` · `vitest 4.1.10→5.0.5` · `oxlint-tsgolint` / `chai` / `tinybench` / `std-env` 等传递依赖；`vue` / `axios` / `dexie` / `nue-ui` / `jsdom` / `typescript` / `electron` 版本**零变化**）；② `scripts/guard-dist-comments.mjs` 5 处 `U+200B` → `*\/`（1.3.0 的 `eslint(no-irregular-whitespace)` 会报 5 error；改法不提前闭合块注释、语义不变）；③ oxfmt 0.73 重排 2 文件（`docs/adr/2026-09-24-project-archive.md` 的 `****` → `\*\*\*\*`；`packages/domain-task/src/application/usecases/__tests__/task-archive.test.ts` 的 `vi.fn` 参数换行）—— **均语义零变化**（`****` 用 markdown-it 14 实测：改前/改后渲染 HTML 逐字相同）；④ `AGENTS.md` +11 行（1.x `vp config` 自动追加 `## Built-in Commands vs Scripts` / `## Tool Versions`，**必须提交**，否则每次 `pnpm install` 脏工作区 ⇒ `guard:commit-scope` 恒阻断）；⑤ `docs/qa/2026-09-23-task-export-multi-format-acceptance.md` 3 处伪围栏（单反引号 `` `text ``）→ 真 ` ```text `（开/闭各 3 行；另 2 处空行由 oxfmt 强制插入、1 处闭合行缩进 2→0 —— 第 41 行原在列表项内缩进 3 空格，1.3.0 会把围栏重排到 4 空格并把**围栏外**内容当正文折叠双空格，故只能提到顶层 0 缩进；**围栏内命令输出一字未动**，`Tests  1 failed` 的双空格与 `207:50  expect` 的双空格均在）；⑥ 本台账 + 缺陷池（新增 `DEF-167`）。
- **门禁（worktree `/tmp/t805-vp13`，node 24.22.3，独占无并发）**：`pnpm install` rc=0（未触发 `minimumReleaseAge`）· `vp fmt --check` **2077 文件 0 待改** · `vp check` **0 error / 63 warning**（1655 文件）· 全仓 `vp test --run` **496 文件 / 4025 例 / 4019 通过 / 6 跳过 / 0 红**（286.8s）· 七守卫 rc=0 + `guard:audit` rc=0 **advisory 2**（原 10，仅剩 `glob`×1 / `minimatch`×1）· `webapp build` rc=0 · `desktop:build` rc=0（含产物注释守卫：116 产物 / 注释 9 条全为打包器标注）· 移动端红线 `git status --porcelain -- packages/presentation-react apps/mobile` = **0 行**。
- **vitest 5 回归面（arch 指定三类，全绿 0 红）**：`not.toHaveBeenCalled` 104 文件 · `mock.calls[` 51 文件 · `mockClear` 32 文件 · `restoreAllMocks` 116 文件。**关键发现 = v5 把 `clearMocks` 默认值从 `false`（v4.1.10）改成 `true`**（`node_modules/vitest/dist/chunks/defaults.*.js` 实证 + 官方迁移指南「`clearMocks` is enabled by default」）。**A/B 探针有牙**：两例共享 `vi.fn`、第二例断言历史为 0 —— 默认下通过，显式 `clearMocks: false` 下**失败**。**再用 `clearMocks: false`（v4 语义）跑全仓 = 496 文件 / 4025 例 / 4019 通过 / 6 跳过 / 0 红**（与默认逐项相同）⇒ 本仓无用例依赖跨用例 mock 调用历史，**新默认语义中性、无假绿** ⇒ `vp migrate` 会加的 v4 兼容垫片 `test.clearMocks: false` **不需要**（已在 `vite.config.ts` 验证后回退，工作区无残留）。
- **`vitest.setup.ts` localStorage 兜底**：vitest 5 下**仍生效**。Node 24.22.3 与 **Node 26.12.1**（`mise exec node@26.12.1`，即历史上 95 文件 / 597 例假红的那个版本）各跑探针 **3/3 绿**：`localStorage` 可用 · `instanceof Storage` 成立 · `vi.spyOn(Storage.prototype,'getItem')` 仍能拦截 · 删掉后 `ensureLocalStorage()` 可重新注入（返回 `true`）。探针文件已删、未入库。
- **1.x 配置迁移项 = 无**（只列不改）：仓库未用 1.0 移除的 `vite-plus/test/{coverage,reporters,environments,snapshot,browser-webdriverio}`、无 `vitest/*` 直引、无 `test.browser` / `test.api` / coverage 阈值 / inline projects / `bench` / `test.sequential`；各 `tsconfig*` 无已废弃选项（`importsNotUsedAsValues` / `preserveValueImports` 等 0 命中）；`fmt` / `lint` / `staged` 三块在 1.3.0 下原样有效（`vp fmt` 与 `vp check` 实跑即证）。唯一「迁移项」是 opt-in 的 v4 兼容垫片，已按上条实证不需要。
- **运维事实（新增，跨批有效）**：`pnpm install` 会自动跑 `prepare: vp config`，1.x 会**往 `AGENTS.md` 追加 11 行**（`## Built-in Commands vs Scripts` + `## Tool Versions`）。⇒ ① 每次 install 后先看 `git status`；② 若这两节缺失，`guard:commit-scope` 会因「AGENTS.md 脏」阻断提交；③ ⛔ 不要为过 fmt 手工删这两节。
- **`docs/` 下真 ` ```text ` 围栏准数（本批实测，一条命令口径）**：**138 处 / 56 文件**（本批新增 3 处 / 1 文件 ⇒ 改动前 **135 处 / 55 文件**，与 PM 实测一致；arch 报的 152/70 **口径不同**，不入账）。

## 一之一三、机制 pin 升级：`nao-fleet` 0.40.0 → 0.42.0（`chore` · 2026-12-02）

- **起因**：会话开机自检发现远端 `0.42.0` 已发布；用户 2026-12-02 批准升级（无人值守模式执行）。
- **上游要点（`v0.41.0` / `v0.42.0`，均 MINOR、无破坏性）**：① 后端**自判**，不必再 `export NAO_TERMINAL=app`（有 `HERDR_ENV=1` ⇒ TUI，否则有 `HC_*` ⇒ 桌面版，两族都在时 TUI 优先）② **升级不再产生提交** —— `init` 建 `.pi/.gitignore` 挡住 pin 与入口，**已存在就不动**（内容不全也只在体检提示）③ herdr TUI **默认会话**下 `ensure` 不再报「会话名不可用」④ `check` 的「生效后端」行给出判定依据（显式设置 vs 自判）⑤ 工程口径同步（前后端共用默认口径；infra 卡补「默认拒绝 / 告警只写口径」两条）⑥ 入口检查不再误报历史归档里的旧路径。
- **一次性两步迁移（0.42.0 发布说明要求）**：`npx nao-fleet init`（生成 `.pi/.gitignore`；已存在则跳过）+ `git rm --cached .pi/settings.json`（只移出索引，文件仍在本地）。
- **本仓改动面（6 文件，零源码 / 零测试 / 零构建配置）**：`.pi/settings.json` 出库（本地 pin `0.40.0 → 0.42.0`，文件保留）· 删 `.agents/scripts/nao-fleet.sh`（119 行 shim）与 `.agents/.nao-version`（0.40.0 起废弃；工作区早前已删，本次一并提交）· `AGENTS.md`（pin 与入库面改口径 + 角色卡版本 PM v47 / qa v19 / arch v16 / rd-fe v18 / rd-be v17 / rd-infra v11 / uiux v7，清单项数实测未变 76/27/38/22/31/25）· `docs/reports/defect-pool.md`（**行尾被前序会话误改成 LF 的 550 行假 diff 修回 CRLF**；实内容 = `DEF-168` 一行 + 台账一行）· 本文件。
- **裁定记录（PM 2026-12-02）**：上游「pin 不入库」与项目旧口径（pin = 唯一版本权威、入库）冲突。PM 先试图保留入库，但 `check` 会**每次**提示「`.pi/settings.json` 仍被 Git 跟踪（pin 属本机声明）」⇒ 决定**跟上游**；仓库内的机制版本权威改为 **`AGENTS.md` 机制段 + 本台账**两处同步，升级时两处都必须写（否则版本在仓内不可知）。
- **门禁**：`./.pi/nao-fleet.sh check` rc=0（`roles=7 · files=76`；`.pi` 相关提示已消失）· `vp check` 0 error（见提交 PR）· 六守卫 rc=0 · 移动端红线 0 行 · 无全仓测试需求（零源码改动，仅文档 + 机制文件）。

## 一之一四、依赖安全告警止血批（`chore` · Issue #411 · PR #412 · 2026-12-02）

- **起因**：`DEF-168`（2026-12-01 登记，用户已选范围 A）。**实测范围已扩大** —— PM 复测 `pnpm audit` = **27 条**（critical 1 · high 20 · moderate 6；登记时 3 条），按包归并 `tar×18 · glob×2 · minimatch×2 · vite-plus×2 · cross-spawn×1 · terser×1 · ws×1`；`audit --prod` = 3 moderate；`guard:audit` exit 1。
- **分工**：`T806` rd-infra（范围 A + 同级可修条目 + tar 分诊）· `T807` rd-infra（tar 跨 major 的三平台预演证据）· `T808` rd-infra（把 tar override 并入 #412）。
- **改动面（3 文件，无业务源码 / 无测试 / 无业务构建逻辑）**：`pnpm-workspace.yaml`（catalog 两行 `vite` / `vite-plus` → **1.5.1** + 6 条 overrides：`cross-spawn: 7.1.2` · `ws: '>=8.23.0'` · `terser: '>=5.51.3'` · `'glob@13.0.6': 14.0.7` · `'minimatch@9.0.9'` / `'minimatch@10.2.6'`: 11.0.10 · `tar: 8.0.4`）· `pnpm-lock.yaml` · `AGENTS.md`（`vp config` 随工具链自动追加「Running Scripts」段，按既有运维事实保留）。
- **结果**：`pnpm audit` **27 → 0** · `audit --prod` **3 → 0** · `guard:audit` **exit 1 → exit 0**（⛔ 未上调 `MAX_TOTAL`、未改判据）· 实装版本自证（PM 复核）：cross-spawn **7.1.2** / ws **8.23.0** / terser **5.51.4** / glob **14.0.7** / minimatch **11.0.10** / tar **8.0.4**。
- **PM 裁定（本批唯一跨 major 项）**：`tar 7.5.22 → 8.0.4`。上游无短路径（`app-builder-lib@26.18.0` / `node-gyp@13.1.0` 仍声明 `tar ^7.5.7`）⇒ 不接受「等上游」；放行依据 = 发版流水线**三平台预演** run `46888317747` 三 build 全 success（含 mac ad-hoc 签名 + 图标 sha + dmg 挂载校验；产物 250.1 / 262.2 / 112.5 MB）+ 本地 `desktop:build` rc=0 + CDP 窗口存活（1056×928，>0）+ `guard:audit` 0。**未验证面（如实留痕）**：签名 / 公证链路、Release 发布端到端。
- **门禁（rd-infra 全量实测，node 24.22.3，独占无并发）**：`vp fmt --check` 2077 文件 0 待改 · `vp check` 0 error / 64 warnings · 全仓 `vp test --run` **496 文件 / 4025 例 / 4019 通过 / 6 跳过 / 0 红**（267.07s）· 七守卫 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0（116 产物 / 注释 9 条）· 移动端红线 0 行。
- **合并**：PR #412 squash（前置 `c9620466`（9 条修）+ `473d8e3e`（tar 8.0.4，cherry-pick 后 amend message））· Issue #411 CLOSED · 远端 `chore/411-dep-audit` 与 `chore/411-tar8` 已删。
- **遗留（三出口）**：① **接受（含到期日 2027-01-31）**：`tar 8` 在「Release 端到端」的首次实战 = 下次发版；若失败则 `git revert <squash>` 并按 `DEF-168` 复开 ② **关闭**：`DEF-168` 已闭环，缺陷池表体 + 变更记录已回写 ③ 无其它。

## 一之一五、`v1.22.3` 发版（PATCH · 2026-12-02）

- **范围**：`v1.22.2`（`d72dbefd`）之后 8 个提交的事实 —— `16d59bd0` 机制 pin 0.30.0 + `b36da9fb` 缺陷池回写 + `dee59751` 工具链 1.3.0 + `5f37d2e8` 入库面收敛 + `3f5dd09b` 机制 pin 0.42.0 + `ba1092d9` 依赖安全（#411） + `0b236ab5` / `9e6e8c98` `AGENTS.md` 去机制化与重排。**用户 2026-12-02 批准「先发版」**。
- **分支** `nao/release-v1.22.3`（自 `origin/main` `9e6e8c98`，`origin/main..HEAD` = 0）：root / `apps/web` / `apps/desktop` `1.22.2 → 1.22.3`；`CHANGELOG.md` + `docs/releases/v1.22.3.md`（C 端说人话，内部编号下沉技术细节）；`packages/*` 无变化不 bump。
- **口径确认**：`docs/README.md` 不存在 ⇒ 按 @.agents/checklists/deliverable-docs.md §十 的启用判据，「新布局」未启用 ⇒ 发版说明仍落 `docs/releases/`（与 v1.22.0–v1.22.2 一致），⛔ 不擅自改布局。
- **本批首验项**：`tar 8` 在 **Release 端到端**的首次实战（`DEF-168` 遗留①，到期日 2027-01-31）；失败则 `git revert` 该提交并复开 `DEF-168`。
- **待办**：PR → RD 合并 → 注解 tag `v1.22.3` 指向 main 合并提交 → 推送触发打包 → Release（`--notes-file docs/releases/v1.22.3.md`，标题裸版本号）→ **8 产物 + 三份 `latest*.yml` 实核 + 三处版本一致硬校验**。
- **✅ 已发布事实（2026-12-03 实核）**：PR **#417** ⇒ squash **`074db0b8`**（`v1.22.2..origin/main` = 9、`wip(` = 0、远端分支已删、合并前 CI `check` pass / `test` pass 4m26s）· 注解 tag `v1.22.3` 指向该提交 · 打包 run **`47000859428`** 四 job 全绿（mac / win / linux + release，`download-artifact@v8` + `action-gh-release@v3` 连续第三次实战通过）· **tar 8.0.4 首次 Release 端到端实战通过**（三平台产物 250 MB 级正常，`DEF-168` 遗留①可关闭）· Release 已发布（非 draft / 非 prerelease、标题裸版本号 `v1.22.3`）· **8 产物齐**（`latest.yml` / `latest-mac.yml` / `latest-linux.yml` + `.exe` / `-mac.zip` / `.dmg` / `.deb` / `.AppImage`）· **三处版本一致性硬校验通过**：tag `v1.22.3` = root/web/desktop `package.json` = 三份 `latest*.yml` 均 `1.22.3` · Release 正文与 `docs/releases/v1.22.3.md` 归一化**逐字一致（1734/1734）** · 合并后 main CI run `47000688823` 双 job 绿。
- **事故与处置（如实记）**：首推后 PR 的 CI **一次都没触发**（sha 的 Actions run 数 = 0，`ci.yml` 自 `f370175f` 未改动）—— 实测 `githubstatus.com` = **Actions major_outage**（平台级，约 16:26Z–17:0xZ）；期间未使用 `--admin` 强合（用户指示“再试一次”恢复后自然转绿）。RD 会话 `rd-infra2`（`T809`）仅执行 squash 合并，未打 tag / 未发 Release。
- **下一批携带项（BR5：发布后事实词条已写在本节）**：`DEF-168` 遗留① 改判为**关闭**（tar 8 Release 端到端已证）；`DEF-167`（64 warning）到期 2026-12-31 仍待用户三选一。

<a id="batch-419"></a>

## 419 · task-write-stamp-assert（已合并 `9c8d4b37`）

| 任务号 | 状态   | 持有者    | 卡点 | 分支                                      |
| :----- | :----- | :-------- | :--- | :---------------------------------------- |
| 419    | 已合并 | rd-infra2 | —    | `fix/419-task-write-stamp-assert`（已删） |

- **✅ 已合并（2026-12-08，PR #429 → squash `9c8d4b37`）**：`515fa5b7..origin/main` = 1 条、无 `wip()`、CI `check`(28s) + `test`(4m34s) 双绿、`CLEAN`、未用 `--admin`、远端分支已删；**Issue #419 CLOSED**。
- **落地**：断言在 `putWithSyncBase`（按 `table.name === 'tasks'`，不读调用方 `tableName` 参数），四字段必须字符串（前三 `''` 或合法 ISO）；仅 `DEV` 生效，生产产物 grep 0 命中。
- **验收（QA `T862` + `T864` 双 PASS，0 缺陷）**：先红后绿 18F/4P → 22/22（补到 25 例）· 三态 wired · 变异 7 个全红 · 全仓 **512 文件 / 4199 例 / 0 红** · `vp check` 0 error/1705 files · 双构建 rc=0 · 移动端 0 行。
- **观察出口**：O1（converter 非串坏值纵深缺口）→ **#430** · O2（PR 描述「唯一落库入口」措辞）→ 已改终稿 · O3（表身份/合法边界两条用例）→ 已由 `0390cb9d` 固化。
- **口径（防误读）**：本地仓储写入全经断言；4 条 **converter 介导直写**（`sync-service:934/1110/1641`、`conflict-journal:650`、`plaintext-migration:236`、`local-database` v6 `.modify`）不经它，兜底在 converter。
- **未做（留 #426）**：静态守卫 6 类逃逸面整改。
- **环境异常**：`git@github.com:22` 反复被对端关闭 ⇒ push/fetch 走 HTTPS 或重试。

<a id="batch-434-426"></a>

## 434/426 · remove-mobile-and-kernel-wrapup（已合并 `ed74ff05`）

| 任务号  | 状态   | 持有者    | 卡点 | 分支                                 |
| :------ | :----- | :-------- | :--- | :----------------------------------- |
| 434/426 | 已合并 | rd-infra2 | —    | `chore/2026-12-08-remove-mobile-426` |

- **`T878` arch 判定（done）**：`ViewObjectBase` **不进内核**（内核已 19/236，仅余 1 个导出额度，且 `Entity` 需 `dayjs`）⇒ 新建 **`packages/domain-base`**；条目 6 = 22 文件 → 18 清零 + 4 文件 5 条白名单（`query-options`×3 / `unwrap-go-error` / `credential-codes`，理由 = 共同下界），`session-renewal` + `checkin-window` 改 `CheckInWindowPort`（**必填**）；条目 3 原建议「尾换行断言」。
- **条目 3 口径反转（PM 拍板 A，2026-12-08）**：RD 实测 kernel **8/8 无尾换行**，且根 `.editorconfig` `insert_final_newline=false` ⇒ oxfmt **主动删尾换行**，与「必须有 `\n`」硬冲突（`packages/kernel/.editorconfig` 不被识别）。改选 **A：`countLines` = `\n` 数 +（非空且无尾换行 ? 1 : 0）**，删该断言；基线 **236 → 244**（8 文件各 +1，仍 ≤250）。**arch 该条建议作废**，脚本头注释不得再宣称「等价 `wc -l`」。
- **`T879` 删除完成（`e8eecafe`）**：117 文件 / +3539 / −15469；`apps/mobile` + `packages/presentation-react` 两目录消失，`guard:mobile-imports` 整条退场（脚本 + package 脚本 + CI 接线），`MOBILE_REDLINE_ROOTS` / `MOBILE_EXEMPT` / 5 处 `SKIP_PATHS`（清空为 `[]`，用例零删除）/ pomodoro「不得引移动端包」断言（删该条 + 注释）清理；lockfile −288 packages；`vp check` 0 error/1636 files；全仓 506 文件 / 4185 例 / 0 红；双构建 rc=0。
- **`T880` QA 中间复验 = PASS + 4 缺陷**：D1 行尾（3 个 `.mjs` 被 CRLF→LF 整体重写；**更正**：真凶是 `task-01-subtask-inherit.mjs`，`day-view-hit.mjs` 本就 CR=0，QA 报告记错）· D2 README/FEATURES 仍写移动端存在 · D3 PM 把 `AGENTS.md` §9 误判为随移动端失效（`DESIGN.md` §4 约束的是 Web 移动浏览器，仍生效）· D4 `components:167` 校验已删文件 + `pnpm-workspace.yaml` override 理由指 `@lynx-js`。
- **`T881` 四笔（`770c7420` / `d881ffba` / `095f8d4b` / `a6f5f082`）**：D1 CR 恢复（1367/1891/129 与 `origin/main` 相等，diff 各 1 行注释）· D4 override 注释校正 · 条目 5 新建 `packages/domain-base`（17 处 import / 5 包 dep；shared 侧删净；顺带补 `dayjs` 声明）· 条目 6 端口化 + `domainSharedDeep` 五条机械校验（未登记/失效/重复/增条各红）· 条目 3 `countLines` 改逻辑行数（`guard:kernel` 报 **8/244/19**，单行文件计 1 不计 0）。PM 文档（`AGENTS.md` / `DESIGN.md` / `README.md` / `FEATURES.md` / ADR 修订条）已随提交入库。
- **`T882` qa 批末终验 = PASS**（报告 `docs/reports/2026-12-08-434-426-final-qa.md`）。
- **原始派单**：2026-12-08 用户「删除移动端吧，不要了，然后完成 #426」+ 二选一确认（两个目录都删 · `#426` 全做含条目 6）。开工卡 `docs/2026-12-08-remove-mobile-426/kickoff.md`。`#434` = 删 `apps/mobile` + `packages/presentation-react` 并清理守卫/豁免/CI/依赖/文档引用面；`#426` 余项 3/5/6（条目 4 改类名随移动端消失而作废）。
- **✅ 已合并（2026-12-08，PR #435 → squash `ed74ff05`）**：`1f3e8e3f..origin/main` = 1 条、无 `wip()`、CI `check` + `test` 双绿、`CLEAN`、未用 `--admin`、远端分支已删；合并后 main run `48076791676` 双作业 success。
- **关单**：`#434` CLOSED · `#426` CLOSED（六条终态见 Issue 评论：1/2 随 `3a8f332e`、3/5/6 本批、4 作废）。
- **口径留痕**：`countLines` **236 → 244**（逻辑行）；内核仍 8/244/19；`domainSharedDeep` 5 条白名单。
- **QA 误判更正**：`T880` 报 D1 时点的 `day-view-hit.mjs` 实际从未被改（CR=0），真实被改的是 `task-01-subtask-inherit.mjs`。
- **网络**：本日全程 SSH 22 + HTTPS 直连不可用；可靠路径 = `http.curloptResolve` 钉 IP + token HTTPS（RD 侧执行），PM 侧 push 全失败由 RD 代推。

<a id="batch-432-430"></a>

## 432/430 · boundary-lexer-and-converter（已合并 `1f3e8e3f`）

| 任务号  | 状态   | 持有者    | 卡点 | 分支                       |
| :------ | :----- | :-------- | :--- | :------------------------- |
| 432/430 | 待验收 | rd-infra2 | —    | `chore/2026-12-08-432-430` |

- **`T871` arch 选型（done）**：选 **TS Compiler API**（`typescript` 已是根 devDep，lockfile 零改动）；排除 `es-module-lexer`（`export type {} from` 实测返回 `[]`，静默丢整条语句；`.tsx`/整份 `.vue` 直接 Parse error）与 `oxc-parser`（+3.29MB + 20 平台原生 binding，只为省 0.4s）。等价实测 291 文件：旧 1465 / 新 1467（+2 条 `export type`）、旧实现 4 条模板文本假阳性。规格 `docs/reports/2026-12-08-432-lexer-spec.md`。
- **`T872` `#430` 回执（`71375faf`）**：`toRecordStamp(value, field)`（`''` 或 `Date.parse` 可解析）+ `toRecordId`（`parentTaskId` 非空字符串）+ `toRecordGivenUpAt` 保持 `isGivenUpBy`；坏值归 `''` **不抛**；新增结构化事件 `TASK_RECORD_STAMP_NORMALIZED`，**每进程每字段一次**（`{field, valueType}`，不含业务值）。先红 4F/3P → 绿 7P；变异 2 个红/绿；回归 39 文件 / 275 例 / 0 红。PM 拍板 `parentTaskId` 保留任意非空串（含日期形态）——ID 不是时间戳。
- **`T873` `#432` 回执（`df47cc5a`）**：新增 `scripts/lib/collect-module-usages.mjs`（TS `createSourceFile`，覆盖 `import`/`export … from`/`import()`/`require()`/`import =`；`.vue` 取全部 `<script>` 块并换真行号；诊断/未闭合 script/未知 lang ⇒ `ModuleParseError` fail-closed）。既有 56 例语义不变 + 8 新例；`#432` 构造（`await /[a/*]/` + 尾部注释 + 中间越界）由漏拦转红；除法反例 0 伪命中；等价对照 291 文件 onlyNew 0 / onlyOld 4（`search-due-trigger.vue` 模板文本假阳性，非真 import）。成本 433ms → 954ms（+1.7% CI）。
- **`T874` QA 复验 = 放行（1 条 P3）**：全仓 **513 文件 / 4237 例 / 0 红** · `vp check` 0 error/1708 文件 · 八守卫 rc=0 · 双构建 rc=0 · 移动端 0 行 · `package.json`/`pnpm-lock` 零 diff · 产物泄漏 grep 0。D1（P3）：**含 `${}` 的动态说明符在层边界守卫里静默跳过**（旧实现同样绿，非本批回归）= 可用绕过面。
- **`T875` D1 补丁（`68ed2f80`）**：`interpolated` ⇒ **fail-closed 违规**（不看目标前缀），`import()`/`require()` 同口径；生产代码该类写法 **0 处**，真实仓 summary 不变。变异删分支 ⇒ 2 红。
- **`T876` qa 定向复验 = PASS（head `68ed2f80`）**：fail-closed 独立 13 例（插值越界/包根/`.vue`/`require` 全红，无插值模板仍静态判，普通调用不误伤）· 真实仓 summary 与 `T874` 逐字相同 · 生产代码 `import(\`` 计数 0 · 守卫相关 3 文件 / 105 例 / 0 红 · 变异 3 红。**D1 关闭**。观察 O4：`apps/web/src/components/**` 下同一 fail-closed 文案会重复 2 条（扫描根 + components 各报一次，仅噪声，不阻断）。
- **原始派单**：2026-12-08 用户「接着做，不要做未立项的」⇒ 只做已立单 `#432`（边界守卫改真词法解析）与 `#430`（converter 非串坏值兜底）。开工卡 `docs/2026-12-08-432-430/kickoff.md`。`T871` arch 选型（es-module-lexer vs oxc-parser + 迁移路径 + 判据）→ `T872` rd-infra 实现 → `T873` qa 批末。
- **✅ 已合并（2026-12-08，PR #433 → squash `1f3e8e3f`）**：`3a8f332e..origin/main` = 1 条、无 `wip()`、CI `check`(30s) + `test`(3m42s) 双绿、`CLEAN`、未用 `--admin`、远端分支已删；合并后 main run `48056710188` 双作业 success。
- **关单**：`#430` CLOSED（戳字段非串坏值兜底 + 每字段一次告警）· `#432` CLOSED（仅层边界守卫；kernel/barrel/mobile 仍走掩码文本，未立项不做；已知噪声 = components 下 fail-closed 文案重复 2 条）。
- **网络事故**：本日 SSH 22 与 HTTPS 直连均多次超时（135s），台账 push 由 rd-infra2 代推；最终以 HTTP/1.1 + token HTTPS 打通。

<a id="batch-guard-1208"></a>

## 426/423/428 · guard-hardening（已合并 `3a8f332e`）

| 任务号      | 状态   | 持有者             | 卡点 | 分支                               |
| :---------- | :----- | :----------------- | :--- | :--------------------------------- |
| 426/423/428 | 进行中 | rd-infra2 / rd-fe2 | —    | `chore/2026-12-08-guard-hardening` |

- **交付记录（2026-12-08）**：用户「现在开工」= 开工卡通过（`docs/2026-12-08-guard-hardening/kickoff.md`）。
- **`T866` rd-infra2 回执 done(full)**：`a85bb959`（注释掩码抽单一份 `scripts/lib/strip-comments.mjs`，layer/barrel/mobile 三方复用 + kernel 首次接入；`grep "const stripComments"` = 1 处）· `449a9829`（G2：无插值模板按静态判、含 `${}` **fail-closed 拦**、扫描面 0 处无噪声、三态 wired）· `760b5f25`（#423 收敛解：`)`/`]` 后 `/` 入候选 + Issue 三例与 `/[/*]/`·`/[\w/*]/`·`/[a-z/*]/` 夹具）。受影响面 2 文件 / 87 例 / 0 红。
- **`T867` rd-fe2 回执 done(full)**：`43689d64` 用例 C 落 `t675`（域层拿不到「冲突条数」且杀不掉 M4 ⇒ 按二选一规则落 infra）：组内各改一字段 ⇒ journal 恰 1 条 + `conflictFields` 整组四字段 + 落库整组取一方；变异 M4/逐字段均红；实现零改动。
- **`T869` PM 验收读码实报的缺口（rd 修完）**：`strip-comments.mjs` 正则候选分支先于注释判定且未排除 `src[i+1] ∈ {'/', '*'}` ⇒ **`if (s) // …` / `throw // …` / `if (s) /* … */` 的注释不被掩码**（G1 缺陷在窄位置复发）。`36ea5715` 修复：候选先排除注释起点；5 例夹具 + 删修复行 3 红；PM 独立复核（注释掩空、`/[a/*]/` 正则保留、`a / b / c` 除法不受影响、注释后真越界仍可见）。
- **`T868` QA 复验 = 放行（0 阻断，1 条 P3 残留）**：全仓 **512 文件（511+1 skipped）/ 4222 例（4216+6 skipped）/ 0 红**（351s）· `vp check` 0 error / 1706 文件 · 八守卫 rc=0 · 双构建 rc=0（dist 注释守卫 117 产物）· 移动端 0 行。掩码级逐文件对照 1702 文件：同 775 / 新掩码更多 924（旧把 `//`、`/*` 当空正则） / 新掩码更少 3（旧把**真实代码**当块注释，含 `apps/mobile/lynx.config.ts:23`）⇒ 两向收敛、无过度掩码。
- **残留（P3，不阻断本批）**：`#423` 同族 —— 正则前导标识符族（`await`/`void`/`new`/`delete`/`of`）不在候选集，`await /[a/*]/` + 尾部块注释 + 中间真 import 仍可漏拦（4 条件同时成立；非本批引入）。处置：`#423` 以「收敛解」关单 + 新开 Issue 承接残留；观察 O1（字符串/模板内容里的 `from '<spec>'` 被当说明符）为既有口径、非本批回归。
- **PR**：#431（owner rd-infra2，draft）· 提交面：`fb5a1e4d` 文档 → `43689d64`/`a85bb959`/`449a9829`/`760b5f25`/`36ea5715` 代码与用例 → `87d0bb51` QA 报告。
- **✅ 已合并（2026-12-08，PR #431 → squash `3a8f332e`）**：`9c8d4b37..origin/main` = 1 条、无 `wip()`、CI `check`(28s) + `test`(4m41s) 双绿、`CLEAN`、未用 `--admin`、远端分支已删；合并后 main run `48042982613` 双作业 success。
- **关单**：`#423` 以「收敛解」关闭（残留另开 **#432**）· `#428` 关闭 · `#426` **保持 OPEN**（已评论 G1/G2 落地，余 3/4/5/6 待用户/arch）。

<a id="batch-exec-1207"></a>

## 2026-12-07 执行流水（P3a · T853–T860 逐条）

## 四、接续快照（PM 重开用 · 2026-11-24T09:25，2026-12-07 更新）

### 2026-12-07 重开快照（本批 DDD 收敛 P3a）

- **重开原因**：机制 pin `0.44.0 → 0.45.0`（用户同意升级）⇒ 旧会话仍是旧角色卡，按 §三 重开 `pm`。
- **当前分支 / 主干**：工作分支 `refactor/421-p3a`（自 `origin/main` **`15bf65a6`** = P2 合并提交）；本地顶端 `1a2927e6 docs(421): P2 合并留痕 + P3a 立批`（台账 + PRD 文档提交）。
- **当前阶段**：DDD 收敛四批中的**第 4 批 P3a（同步判定上移领域层）**，处于「规格已出、待批 + 待用户拍 D1」；**未写一行实现代码**。
- **产物**：`docs/reports/2026-12-04-p3a-sync-policy-spec.md`（`T853` arch 规格稿 313 行，**untracked**，须随 P3a 首个提交入库）。
- **待用户决策（唯一卡点）**：`D1` —— `valuesEqual` 落 `@nao-todo/kernel` 需把内核上限 **220 → 250 行**、导出 **17 → 18**（规则载体上限属 AGENTS.md「共享内核极小化」四道闸门，超出须用户批准或改方案）。**✅ 2026-12-07 用户已拍板：D1(a) + D2/D3/D4 全按 arch 建议**（`'none'` 通配缺陷同批修 · `sameSyncValue` 改名 `sameWireValue` 保留 · 墓碑谓词只留 domain 一处）。PM 已落：ADR 修订条 + AGENTS.md 内核行上限 220→250；`scripts/guard-kernel.mjs` 的 `MAX_LINES` 与 `guard-kernel.test.ts` 属工程代码 ⇒ 随 P3a 由 rd-infra 改。
- **开工确认（✅ 2026-12-07 用户「开工」通过）**：PM 文档提交 `07a171d7`（规格稿入库 + ADR 修订 + AGENTS 上限 250 + 台账）已推远端。
- **派单（2026-12-07，用户离线值守模式）**：`T854` rd-infra2（`01a250f3`）= C1 判等收敛（kernel `values-equal.ts` · `sync-compare` re-export · 删 `conflict-journal` 重复定义 · `sameSyncValue→sameWireValue` + `'none'` 缺陷修 · `guard-kernel` MAX_LINES 250）；`T855` rd-fe2（C2 判定上移 + C3 收尾）**待 C1 回执后串行派发**（同一 worktree，禁并行改码）。
- **`T854` C1 回执 = done(full)（2026-12-07，`ef72ef40`，PR #427 draft）**：kernel `values-equal.ts`（`isAbsentValue` + `valuesEqual`，导出 17→**19**、236 行 ≤250）· `sync-compare` 改 re-export · `conflict-journal` 改 re-export kernel（无包层）· `sameSyncValue→sameWireValue` + `remindRepeat` 字段级归一（`isEmptySyncSentinel` 已删）· `guard-kernel` MAX_LINES 250 + 边界用例。AC11 ①–⑤ 实数齐（`const valuesEqual` 1 处 · 空值集合定义 1 处 · `toLowerCase()==='none'` 0 处 · `name:'none'×''` 旧 true→新 false · `remindRepeat:'none'×''` 仍 true）· 两变异红/绿。受影响面 9 文件 / 65 例 / 0 红 · `guard:kernel` rc=0 · `guard:ddd` rc=0 · `guard:layer-boundaries` = 12/12/0/0。范围外挂起：对象键序判等（现 canonical 仍 `JSON.stringify`）⇒ **待 arch 裁定**（可能进 P2.1 / #426）。
- **`T855` C2 + C3 已派 rd-fe2（2026-12-07）**：5 条纯函数落 `domain-task/domain/policies/**` · `field-merge.ts` ≤90 行 · parity harness 新旧逐字相等 · 领域侧脱离 infra 直测 · C3 `isAbsentStamp` 唯一来源（`domain-no-shared-deep` 白名单项预测为「未做 + 理由」）。回执后走 qa2 变异复核 + arch 合同复核。
- **`T855` C2 + C3 回执 = done(full)（2026-12-07，`b09e8fe0` / `5fd253c7`）**：5 条纯函数落 `domain-task/domain/policies/**`（零 infra import）· `field-merge.ts` **325→84 行**（协议配置拆 `field-merge-protocol.ts`）· parity harness **802 条矩阵**新旧 `merged`/`conflicts` 逐字相等 0 diff · 领域侧脱离 infra 直测（B1–B5）· C3 `isAbsentStamp` 唯一来源 + §Q5 标记落地阶。实数：12 文件 / 105 例 / 0 红 · `guard:layer-boundaries` 12/12/0/0 · 六守卫 rc=0 · 移动端 0 行 · 三变异红/绿。**C3-② 未做（合理）**：`ViewObjectBase` 仍在 `shared/types`、`domain-no-shared-deep` 段尚不存在。
- **复验已派（2026-12-07）**：`T856` qa2 = 独立复验（AC11 复算 · `'none'` 收窄的影响面 · parity 快照真伪 · ≥6 变异 · 批末全范围 10 项门禁 + 双构建 · §4.3 抽验 4 条）· `T857` arch = 合同复核 6 问（判定一致性 / 适配器真搬 / harness 牙 / 第三份判等残留 / 键序裁定 / C3-② 判读）。串联：QA 重负载独占，arch 只读。
- **`T857` arch 合同复核 = 可合并无阻断（2026-12-07，报告 95 行）**：B1–B5 无语义漂移 · 适配器真搬走（decision 体在 domain，84 行只编排）· parity 快照与旧实现逐字相同；arch 自做变异（`resolveScalarField` 的 L==B⇒R 改 ⇒L）⇒ 1 failed 命中 12 条矩阵。**新报 R-B（阻断风险非阻断）**：`conflict-value-format.isUnsetValue` 与 kernel `isAbsentValue` 今日同口径但**不同源**，AC11② 异名抓不到 ⇒ 挂 `#426`。**R-C**：parity 快照加「不得 import `../field-merge`」断言 ⇒ 采纳，待 QA 结论后只补测试文件。键序（现 canonical `JSON.stringify`）→ 本批不改可（合并域全标量/数组，无键序假冲突）；若来对象字段再进 `#426`。C3-②「不做」成立。
- **口径更正 D-Q4a（2026-12-07 PM 追认）**：kernel 导出数 **19**（非 D1 写的 18）—— 合同 §2.3 代码块本就声明 `isAbsentValue` + `valuesEqual`；ADR 修订条 + 合同 §2.3/§7 D1 已改。
- **`T856` QA 复验 = PASS（2026-12-07，0 缺陷 / 5 观测）**：AC11 ①–⑤ 实数齐（`const valuesEqual` 1 处、空值集合定义 1 处、`toLowerCase()==='none'` 0、`name:'none'×''` false、`remindRepeat:'none'×''` true）· `'none'` 收窄影响面 277 对样本：旧真→新假 68、**旧假→新真 0**（新等值集 ⊆ 旧 ⇒ 不会新生假冲突）· parity 快照与 `07a171d7` 仅 2 hunk（注释 + import）· **变异 10/10 全红**（含 M6 domain 引 infra → layer-boundaries rc=1）· 全范围 11 项全绿：`vp check` 0 error/64 warning/1703 files · 全仓 **509 passed + 1 skipped (510 文件) / 4164 passed + 6 skipped (4170 例) / 0 红** · 六守卫 rc=0 · kernel 8/236/19 · 移动端 0 行 · webapp build rc=0 · desktop:build rc=0（117 产物注释守卫 OK）。
- **观测出口（PM 裁定）**：O1（t675 对「逐字段混搭」不敏感）→ **新开 Issue #428**（判据缺维度）· O2（parity 对 B5 不可见）→ 采纳 arch R-C，派 `T858`（快照自足化 + B5 三态 parity + 静态断言）· O3/O4/O5 → 出口C（只记帐，不返工）。
- **`T858` R-C 已派 rd-fe2（2026-12-07）**：待回执后由 qa2 做一次定向复验。
- **`T858`/`T859` R-C 收口（2026-12-07，`1c98c632`，QA 定向复验 PASS）**：parity 快照自足化（唯一 import = kernel；旧 `isAbsentStamp` 与 6 键忽略集内联冻结，与 `07a171d7` 逐字一致）· B5 三态 parity 落地 · `t858-parity-snapshot-integrity` 静态断言（`?raw`，防空转）。**O2 实证收口**：QA M4（偷换现行 domain 墓碑谓词）= 2 failed（T856 时同变异 parity 保持绿）· M1（快照指向新实现）= t858 红 5 条（parity 天然盲，仅静态断言有牙）· 定点 2 文件 / 8 例 / 0 红 · `vp check` 0 error/1704 files。
- **合并授权（2026-12-07）**：交 rd-infra2（PR owner）在 PR #427 上 squash 合并；PM 不亲自合并、不 push main。合并后：Issue #421 由 PM 关单（P0–P3a 全完成）· 台账回填合并 commit · **不发版**（纯内部重构、无用户可见变更；下次发版时随其他变更一起走，tag/release 待用户回来定）。
- **规格要点（PM 已读，口径已确认）**：只上移 **5 条**判定（标量三方 / 提醒四字段原子组 / 标签集合并集 / 归档优先 / 墓碑谓词）→ `packages/domain-task/src/domain/policies/**` 纯函数；落 **3 个提交**（判等收敛 + `'none'` 缺陷修正 / 5 条上移 + infra 适配器瘦身 / 收尾）；**发现既有缺陷**：`isEmptySyncSentinel` 把任意字符串 `'none'` 当空 ⇒ 任务名 `'none'` 与空名判等（伪 stale），须同批先写可失败用例再修。
- **开放 Issue（均非本批范围）**：`#421`（母单，保持 OPEN）· `#423` 守卫同族绕过 P3 · `#426` P2.1 收尾 · `#419` 空戳运行期断言。
- **门禁基线（P2 合并时，`15bf65a6`）**：`guard:layer-boundaries` = `files 12 · assembly 12 · type 0 · runtime 0`；`legacy.entries=[]`、`baseline` 全 0。本地跑守卫须 `LAYER_BOUNDARIES_BASE_REF=origin/main` 且先 `fetch`。
- **舰队现状（`intercom list` 2026-12-07）**：本仓仅 `pm3` 在线，`rd-*` / `qa` / `arch-designer` 均已回收或无记录 ⇒ P3a 派发前须先 `ensure` 拉起（arch 已出规格，实现期需 `rd-fe` / `rd-infra` + `qa`）。
- **调度约束（沿用）**：全舰队共用同一 worktree ⇒ **改码与全仓重负载测试不得并行**，派单时写明谁先谁后。
- **下一条历史快照（2026-12-02 口径，保留备查）**：

- **批次终态**：main = **`dee59751`**，工作区除本文件外干净、无 stash、无打开中的 PR。`v1.22.2` 已发布（8 产物齐）· 走查 **W1–W5 + C1–C5 全过** · **`#391` 工具链升级已合并 `dee59751`**（`vite-plus 1.3.0` ⇒ `vitest 5.0.5` / `oxfmt 0.73` / `oxlint 1.88`；`guard:audit` **10 → 2**）· **`#406` 文档回写已合并 `b36da9fb`**。
- **本文件是「已写未提交」**（= 本节 + 下条回填）。新 PM 首件事：把它折进**下一个任务 PR** 一并提交；⛔ 不为它单开文档 PR、⛔ 不要 `git checkout` 回退。它是 tracked 未暂存文件，会让 `guard:commit-scope` 对**他人**提交报阻断 ⇒ 下个任务提交前按既有纪律 `git stash push -m "T805 尾巴" -- docs/tasks-state.md`，或直接把本文件纳入该次 pathspec。
- **台账回填（据实修正，勿单开 PR）**：§一之一二 第 2 行仍写「PR **#407**（Draft，未合并 —— 等 PM 授权）」⇒ 实际已 squash 合并 **`dee59751`**，main CI run **`45362989212`** 双 job 绿，分支本地/远端均已删。
- **门禁现状（main `dee59751` 实测，1.3.0 下）**：`vp check` **0 error / 63 warning**（1655 文件）· 全仓 `vp test --run` **496 文件 / 4025 例 / 4019 通过 / 6 跳过 / 0 红** · 七守卫 rc=0 · `guard:audit` **advisory 2** · 移动端红线 **0 行**。
- **待用户决策（无在制）**：① **`#376`** 仓储 `list()` 整表解密（P2；须先派 `arch-designer` 出方案，⛔ 不可直接派实现）② **`DEF-167`** 63 条 warning（25 条在 `packages/presentation-react`，移动端红线；到期 2026-12-31，三选一：修 web/presentation 侧 38 条 + 规则级豁免 / 续期 / 关闭该类规则）③ **`DEF-168` 依赖安全告警（2026-12-01 新增，已排下一批）**：用户已选**范围 A 止血** = `vite-plus` 1.3.0 → **1.5.1** + `cross-spawn` override **7.1.2**；`glob` / `minimatch` 两条 moderate 维持挂账（上游无解）。**门禁现状已变**：`pnpm run guard:audit` **exit 1**（`critical 1 · high 2 · moderate 3`）⇒ 上面「`guard:audit` advisory 2」是 2026-11-24 口径，**现已失效**；发版前必须先清 `DEF-168` 或显式放行。
- **舰队会话**：`rd-fe` / `rd-infra` / `arch-designer` 已于 2026-11-24 09:24 由 PM 回收（`nao-fleet.sh close`，回收前三者均 `idle` 且已回终态回执）。nao-skills 的 5 个他仓会话（`pm(T555)` / `arch-designer(T564)` / `qa(563)` / `qa2(T564)` / `rd-infra(T564)`）**不归本仓回收**。
- **角色卡版本**：pin 已 `0.30.0`（`16d59bd0` 入库）⇒ 新开会话加载 PM **v40** / arch v15 / rd-fe v14 / rd-infra v6 / uiux v4 / qa v17。**回收前的那些会话内存里仍是 0.26.0 旧卡** —— 这是今日两次跨仓误投（`arch-designer(T564)` 与 `qa(563)` 误投本仓 PM）的根因之一；新会话投递一律用**会话 id**，勿用裸名 `pm`。
- **dev server**：`http://localhost:5173` 仍在跑（`setsid` 常驻，日志 `/tmp/webdev.log`），但进程启动于升级**前**、跑的是 `vite-plus-core@0.2.6` 二进制 ⇒ 要走查需先 `pkill -f 'pnpm dev'` 再按 §三 方式重启，否则看到的不是 1.3.0 下的构建。

- **2026-12-02 追加**：机制 pin 已 `0.40.0 → 0.42.0`（见 §一之一三）⇒ **「pin 入库」旧口径作废**，机制版本权威 = `AGENTS.md` 机制段 + 本台账两处；`.pi/settings.json` 与入口软链均为本机声明，升级不再产生提交。角色卡已换 PM **v47** / rd-fe **v18** / rd-be **v17** / rd-infra **v11**（**本会话内存里仍是旧卡**，行为以新版为准须重开会话）。
- **2026-12-02 队列（用户指定顺序）**：① 机制包提交（✅ PR #410 已合并）② `DEF-168` 依赖安全止血（`vite-plus` → 1.5.1 + `cross-spawn` override 7.1.2，出 `guard:audit` 转绿）③ 其余（`#376` / `DEF-167` / Electron E2E）**做完 ①② 再由用户定**。用户已切到无人值守模式，直到其发消息。
- **2026-12-02 文档治理（用户指令）**：`AGENTS.md` **去机制化** —— 删掉整块「nao 舰队接入」（形态 / pin / 角色与流程 / 队列命令 / 角色卡版本 / 任务完成协议 / 会话收窗 / 派单纪律 / 机制发布形态 / CodeGraph 与 UI 模板的机制指针），保留并重排为项目自身口径：工程规范（校验 / 全范围门禁 / 测试提速 / 提交 / 行尾 / 结构检索 / 判据纪律 / 本地走查 / 发版 / 主干同步）+ 项目红线。`guard:gate-pathspec` 要求「全范围门禁」段内出现 `git status` 命令 ⇒ 该段改用粗体领先段（`###` 标题与正文之间的空行会让守卫抓不到）。

- **2026-12-02 收口（本批第二条）**：`DEF-168` 依赖安全告警已闭环并入主干（**PR #412**：`pnpm audit` 27 → 0 · `audit --prod` 3 → 0 · `guard:audit` **exit 0**；唯一跨 major = `tar 8.0.4`，依据是三平台发版预演 run `46888317747` 全绿）。**下次发版是 tar 8 在 Release 端到端上的首验**，失败则 revert 该提交并复开 `DEF-168`。

- **✅ `T860` P3a 已合并（2026-12-07，PR #427 → squash `515fa5b7`）**：`15bf65a6..origin/main` = 1 条、无 `wip()`、CI `check`(31s) + `test`(3m1s) 双绿、`mergeStateStatus=CLEAN`（未用 `--admin`）、远端分支已删；合并后 main 本地快进 + 本地分支已删。**Issue #421 已 CLOSED**（附四批验收摘要 + 口径更正 + 四个遗留单指针）。
- **批末事实（合并后 main `515fa5b7` 实跑，PM 验证）**：`guard:kernel` = 8 文件 / **236 行** / **19 导出**（≤250/≤20）· `guard:layer-boundaries`（BASE=origin/main）= `assembly 模式 7 条 / 当前命中 12 · legacy 0→0` rc=0。
- **不发版（PM 裁定，用户回来可推翻）**：本批纯内部重构、零用户可见变更 ⇒ ⛔ 不打 tag、⛔ 不发 Release；下次发版随其他变更一起走。
- **本批会话**：`rd-infra2` / `rd-fe2` / `qa2` / `arch-designer` 均已 `idle`（常驻会话，不回收）；PM context 仍低 ⇒ 未重置。
- **台账归档（2026-12-07，PM）**：已完成批次流水搬 `docs/tasks-archive.md`（逐字保留 + 批次锚点），主台账只留活批次 + 批次索引（原 307 行 → 40 行内）。

<a id="batch-prev-terminal"></a>

## 上一批次终态（v1.20.2，2026-11-13）

## 二、上一批次终态

- **✅ `v1.20.2` 已发布（2026-11-13，批次终态）**：发版 PR **#352** ⇒ squash **`787b301b`** · 注解 tag `v1.20.2` · Release 已发布（正文与 `docs/releases/v1.20.2.md` 归一化逐字一致 1924/1924）· 8 产物齐全 · 打包 run `43392992600` 四 job 全绿；版本 root/web/desktop **1.20.2** · `presentation` **0.12.0** · `shared` **1.6.0**。服务端无改动。
- 代码冻结点：变更历史活动流改造 PR **#351** ⇒ `2b5f2cde`。