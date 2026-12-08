# 任务状态（PM 维护，运行时事实）

> 每次派发 / 回执 / 验收 / 抢占后更新本文件；PM 会话重开（`ensure --force`）后**先读本文件重建状态**再继续调度，不依赖历史消息。
> 本文件只记**运行时**任务状态，**已终签批次只留一行 + 提交号**。2026-11-13 之前的完整流水已于 2026-11-20 归档到 `docs/archive/tasks-state-history-2026-11-20.md`（逐字保留，需要追溯时读它 + `CHANGELOG.md` + `docs/prds/` + `docs/adr/`）。

## 批次索引

| 任务号         | 归档锚点                                    | 状态   | 完成日期   |
| :------------- | :------------------------------------------ | :----- | :--------- |
| 421            | `docs/tasks-archive.md#batch-421`           | 已合并 | 2026-12-07 |
| 376            | `docs/tasks-archive.md#batch-376`           | 已发布 | 2026-12-03 |
| 354            | `docs/tasks-archive.md#batch-354`           | 已合并 | 2026-11-20 |
| 1120-1202 批次 | `docs/tasks-archive.md#batch-hist-1120`     | 已发布 | 2026-12-02 |
| 1120 批次终态  | `docs/tasks-archive.md#batch-prev-terminal` | 已发布 | 2026-11-13 |

> 2026-11-13 之前的完整流水在 `docs/archive/tasks-state-history-2026-11-20.md`（非本台账批次，不入表）。
> 本批执行流水（T853–T860 逐条）在 `docs/tasks-archive.md#batch-exec-1207`。

## 一、当前批次（在制）

- **无活批次**：DDD 业务收敛治理 P0–P3a 四批已全部合并（main `515fa5b7`），Issue #421 已 CLOSED。开工前先读本文件接续快照 + `docs/reports/2026-12-04-p3a-*.md`（规格 / QA / arch 三份）。
- **批次验收基线（main `515fa5b7`，2026-12-07 QA 实测）**：`vp check` **0 error / 64 warning / 1703 files** · 全仓 `vp test --run` **510 文件（509 + 1 skipped）/ 4170 例（4164 + 6 skipped）/ 0 红** · 八守卫 rc=0 · `guard:kernel` **8 文件 / 236 行 / 19 导出** · `guard:layer-boundaries`（BASE=origin/main）= `assembly 模式 7 / 命中 12 · legacy 0→0` · 移动端红线 **0 行** · `webapp build` + `desktop:build` rc=0。
- **开放 Issue（下一批候选，待用户定序）**：`#423` 层边界守卫同族绕过（bug）· `#426` P2.1 收尾（内核守卫边界 / `ViewObjectBase` 待搬 / `isUnsetValue` 同源化 / 对象键序判等）· `#419` tasks 写入路径空戳运行期断言（bug）· `#428` 提醒四字段「逐字段混搭」缺独立守卫用例。

## 观察 / 定时 / 已接受

- **观察｜台账表头逐字 ⇄ oxfmt 冲突（2026-12-07）**：`vp check --fix` 会把 markdown 表格按列宽 padding（`| 任务号     | …`）⇒ 机制 `check` 的「批次索引表头逐字」判据无法同时成立（warn-only、不改 rc，已实测）。本仓不为此关闭 md 格式化；缺陷属机制方（`nao-fleet` 判据宜先 trim 再比对），需其 PM 定。
- **观察｜`'none'` 收窄已复核**：旧「任意字符串 `'none'` 当空」只在 `remindRepeat` 是合法哨兵；污染面 277 对样本中「旧假→新真」= 0（`docs/reports/2026-12-04-p3a-qa-report.md`）。
- **定时｜`DEF-167`** 64 条 warning，到期 **2026-12-31**（修 web/presentation 侧 / 续期 / 关闭该类规则）。
- **已接受｜P3a 观测 O3/O4/O5**：infra 经深路径引 domain policies（方向合法）· `guard:ddd` 不覆盖 domain→infra（由 `guard:layer-boundaries` 守）· AC11③ 字面判据过紧 —— 只记录，不返工。
- **已接受｜不发版**：P3a 零用户可见变更，未打 tag / 未发 Release；随下一次用户发版一起走。

## 419 · task-write-stamp-assert

| 任务号 | 状态   | 持有者    | 卡点 | 分支                              |
| :----- | :----- | :-------- | :--- | :-------------------------------- |
| 419    | 待验收 | rd-infra2 | —    | `fix/419-task-write-stamp-assert` |

- **交付记录**：2026-12-07 用户「修」= 开工卡通过（`fix` 轻通道，卡见 `docs/419-task-write-stamp-assert/kickoff.md`）；`T861` 派 rd-infra2 → **回执 done(full)** `cce6762b` / PR #429 draft：断言在 `putWithSyncBase`（`import.meta.env?.DEV` 生效，按 `table.name === 'tasks'` 只查四字段必须为字符串；前三者 `''` 或合法 ISO）。红→绿：未加断言 **18 failed / 4 passed** ⇒ 加后 **22/22**；三态 wired（DEV=true 抛错 / DEV=false 不抛 / 非任务表不抛）；生产消除 dist grep `T861`=0、`assertTaskWriteStamps`=0（邻接 `syncedServerUpdatedAt`=27 证非假阴性）；变异 ① 只查 null ⇒ 14F ② 去表名判定 ⇒ 3F。受影响面：`persistence-local` 32 文件/247 例/0 红 · 同步关键面 6 文件/41 例/0 红 · `vp check` 0 error · 五守卫 rc=0 · 移动端 0 行。
- **`T862` qa 复验已派（2026-12-07）**：重点查「是否存在绕过 `putWithSyncBase` 直写 tasks 表的路径」+ 攻击断言本身 + 生产消除复核 + 批末全范围门禁。
- **环境异常（沿用 T860 事实）**：本机 `git@github.com:22` 连续被对端关闭 ⇒ push/fetch 走 HTTPS + `gh auth git-credential`；`LAYER_BOUNDARIES_BASE_REF` 用已核实的 `origin/main` 基线时须注明。
- **原始记录**：验收 4 条：先红后绿 · 断言落唯一写入口且只对 tasks · 生产构建不含断言 · diff 只碰修复路径。
- **背景指针**：Issue #419 · 逃逸证据 `docs/qa/2026-12-03-T814-376-verify.md`（F9）· 相关 `#376`。

## 四、接续快照（PM 重开用 · 2026-12-07 批次终态）

- **批次终态**：main = **`515fa5b7`**「同步判定归位 + 判等收敛（421 P3a）」；工作区**仅本文件 + `docs/tasks-archive.md`** 在制（合并后回填 + 台账归档，待随下一批提交，⛔ 不单开文档 PR）；无在制分支、无打开中的 PR、无 `wip()` 提交。
- **本批完成度**：P0（层边界守卫 + 白名单，`d09e60be`）→ P1（运行时穿刺 27→0，`1f157199`）→ P2（kernel 独立成包，`15bf65a6`）→ P3a（判等收敛 + 5 条判定上移，`515fa5b7`）；Issue #421 CLOSED。**P3b（合并执行上移）用户已裁定不做**。
- **P3a 关键事实（防复发）**：判等唯一实现 = `@nao-todo/kernel` 的 `valuesEqual`；`'none'` **不再**通配空值（旧缺陷会让任务名 `'none'` 与空名判等、真冲突判 applied ⇒ 丢本地修改，已修）；`remindRepeat` 的 `'none' ⇄ ''` 归一只在 infra wire 层；5 条业务判定在 `packages/domain-task/src/domain/policies/**`。D1 批「导出 17→18」是笔误，实测 **19**（≤20）。
- **未决事项（用户回来先看三条）**：① **发版**：本批未打 tag / 未发 Release（纯内部重构、零用户可见变更）⇒ 是否补 PATCH 由用户定 ② **下一批选序**：`#423` / `#426` / `#419` / `#428` ③ `DEF-167`（64 条 warning）到期 **2026-12-31**，仍待三选一（修 / 续期 / 关闭该类规则）。
- **舰队现状（2026-12-07）**：`rd-infra2` / `rd-fe2` / `qa2` / `arch-designer` 在线且 `idle`（常驻会话，不回收）；PM 本会话 context 仍低 ⇒ **未重置**，随时可交接。
- **调度约束（沿用）**：全舰队共用同一 worktree ⇒ **改码与全仓重负载测试不得并行**；派单写明谁先谁后。

## 三、长期环境事实（滚动，跨批有效）

- **GitHub 出网**：HTTPS 间歇 135s 超时 / 偶发 `flush 包` 半包 ⇒ push（含 tag）**重试 2–4 次**，`gh` 侧不受影响；`git@github.com:22` 不通。
- **`gh` token 已补 `workflow` scope（2026-11-23 用户执行 `gh auth refresh -s workflow`）** ⇒ 现可直接改 `.github/workflows/**`；scopes 实测 = `admin:public_key / gist / read:org / repo / workflow`。
- **本机 mise**：全局 `node 24.22.3` **不提供 pnpm** ⇒ 用 `mise exec node@24.22.1 -- pnpm …`；本仓要求的 Node 版本见 `.node-version`（本批新增）。
- **本地栈**：`nao-todo-server` 的 `docker compose up -d`；web dev 用 `setsid nohup` 起（⛔ 不用 tmux 托管），日志 `/tmp/webdev.log`，地址固定 `http://localhost:5173`（后端 CORS 白名单只有 5173/5174）。
- **飞书桥接**：`pi-remote-feishu@0.1.6`，配置 `nao-todo/.pi/feishu.json`（600/已忽略），`setsid` 常驻、日志 `/tmp/feishu.log`；三坑（`allowUsers: []` = 谁都不允许 · `stream-card` 需 `cardkit:card:write` 且权限改动须发版 · `rendering.mode:"text"` 静默）与 `dist/feishu/channel.js` 的 `senderId` 本地补丁（升级会覆盖）见归档。
- **走查载体**：一律本地 dev ↔ 本地后端；⛔ 不用 Vercel 分支预览（有登录墙）。视觉 / 真机走查由用户本人执行，PM 只给可勾选清单。