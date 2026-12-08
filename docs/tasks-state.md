# 任务状态（PM 维护，运行时事实）

> 每次派发 / 回执 / 验收 / 抢占后更新本文件；PM 会话重开（`ensure --force`）后**先读本文件重建状态**再继续调度，不依赖历史消息。
> 本文件只记**运行时**任务状态，**已终签批次只留一行 + 提交号**。2026-11-13 之前的完整流水已于 2026-11-20 归档到 `docs/archive/tasks-state-history-2026-11-20.md`（逐字保留，需要追溯时读它 + `CHANGELOG.md` + `docs/prds/` + `docs/adr/`）。

## 批次索引

| 任务号         | 归档锚点                                    | 状态   | 完成日期   |
| :------------- | :------------------------------------------ | :----- | :--------- |
| 421            | `docs/tasks-archive.md#batch-421`           | 已合并 | 2026-12-07 |
| 419            | `docs/tasks-archive.md#batch-419`           | 已合并 | 2026-12-08 |
| 426/423/428    | `docs/tasks-archive.md#batch-guard-1208`    | 已合并 | 2026-12-08 |
| 376            | `docs/tasks-archive.md#batch-376`           | 已发布 | 2026-12-03 |
| 354            | `docs/tasks-archive.md#batch-354`           | 已合并 | 2026-11-20 |
| 1120-1202 批次 | `docs/tasks-archive.md#batch-hist-1120`     | 已发布 | 2026-12-02 |
| 1120 批次终态  | `docs/tasks-archive.md#batch-prev-terminal` | 已发布 | 2026-11-13 |

> 2026-11-13 之前的完整流水在 `docs/archive/tasks-state-history-2026-11-20.md`（非本台账批次，不入表）。
> 本批执行流水（T853–T860 逐条）在 `docs/tasks-archive.md#batch-exec-1207`。

## 一、当前批次（在制）

- **活批次**：`432/430`（见下节）。护栏小批（426 G1/G2 · 423 收敛解 · 428）已于 2026-12-08 合并（`3a8f332e`）。#419 已合并（`9c8d4b37`）；DDD 收敛四批（`515fa5b7`）已收口。开工前先读本文件接续快照 + `docs/reports/2026-12-04-p3a-*.md`（规格 / QA / arch 三份）。
- **批次验收基线（main `515fa5b7`，2026-12-07 QA 实测）**：`vp check` **0 error / 64 warning / 1703 files** · 全仓 `vp test --run` **510 文件（509 + 1 skipped）/ 4170 例（4164 + 6 skipped）/ 0 红** · 八守卫 rc=0 · `guard:kernel` **8 文件 / 236 行 / 19 导出** · `guard:layer-boundaries`（BASE=origin/main）= `assembly 模式 7 / 命中 12 · legacy 0→0` · 移动端红线 **0 行** · `webapp build` + `desktop:build` rc=0。
- **开放 Issue（下一批候选，待用户定序）**：`#423` 层边界守卫同族绕过（bug）· `#426` P2.1 收尾（内核守卫边界 / `ViewObjectBase` 待搬 / `isUnsetValue` 同源化 / 对象键序判等）· `#419` tasks 写入路径空戳运行期断言（bug）· `#428` 提醒四字段「逐字段混搭」缺独立守卫用例。

## 观察 / 定时 / 已接受

- **观察｜台账表头逐字 ⇄ oxfmt 冲突（2026-12-07）**：`vp check --fix` 会把 markdown 表格按列宽 padding（`| 任务号     | …`）⇒ 机制 `check` 的「批次索引表头逐字」判据无法同时成立（warn-only、不改 rc，已实测）。本仓不为此关闭 md 格式化；缺陷属机制方（`nao-fleet` 判据宜先 trim 再比对），需其 PM 定。
- **观察｜`'none'` 收窄已复核**：旧「任意字符串 `'none'` 当空」只在 `remindRepeat` 是合法哨兵；污染面 277 对样本中「旧假→新真」= 0（`docs/reports/2026-12-04-p3a-qa-report.md`）。
- **定时｜`DEF-167`** 64 条 warning，到期 **2026-12-31**（修 web/presentation 侧 / 续期 / 关闭该类规则）。
- **已接受｜P3a 观测 O3/O4/O5**：infra 经深路径引 domain policies（方向合法）· `guard:ddd` 不覆盖 domain→infra（由 `guard:layer-boundaries` 守）· AC11③ 字面判据过紧 —— 只记录，不返工。
- **已接受｜不发版**：P3a 零用户可见变更，未打 tag / 未发 Release；随下一次用户发版一起走。

## 432/430 · boundary-lexer-and-converter

| 任务号  | 状态   | 持有者                    | 卡点                    | 分支                       |
| :------ | :----- | :------------------------ | :---------------------- | :------------------------- |
| 432/430 | 进行中 | arch-designer → rd-infra2 | 等 arch 选型结论（432） | `chore/2026-12-08-432-430` |

- **交付记录**：2026-12-08 用户「接着做，不要做未立项的」⇒ 只做已立单 `#432`（边界守卫改真词法解析）与 `#430`（converter 非串坏值兜底）。开工卡 `docs/2026-12-08-432-430/kickoff.md`。`T871` arch 选型（es-module-lexer vs oxc-parser + 迁移路径 + 判据）→ `T872` rd-infra 实现 → `T873` qa 批末。

## 四、接续快照（PM 重开用 · 2026-12-08 护栏小批收口）

- **批次终态**：main = **`3a8f332e`**「守卫硬化：注释掩码统一 + 动态说明符 + 正则候选收敛（426 G1/G2 · 423 收敛解 · 428 用例）」。工作区**仅 `docs/tasks-state.md` + `docs/tasks-archive.md`** 在制（回填与归档，随下一批 PR 提交，⛔ 不单开文档 PR）；无在制分支、无打开中的 PR、无 `wip()` 提交。
- **本批落地**：守卫注释掩码抽成单一实现 `scripts/lib/strip-comments.mjs`（三方复用 + kernel 接入；`if`/`throw` 后注释起点修正）· 模板字面量动态说明符 fail-closed 拦 · `)`/`]` 后正则候选补全（#423 收敛解）· 提醒四字段原子组独立用例（`t675` 用例 C）。
- **关单**：`#423` CLOSED（写「收敛解、非彻底解」）· `#428` CLOSED · `#426` OPEN（G1/G2 已评论落地，余 3/4/5/6）。
- **未决事项（用户回来先看）**：① **下一批候选**：`#430`（converter 非串坏值）· `#432`（正则前导标识符族 P3 / 彻底解方向）· `#426` 余四项（条目 4 动移动端**需用户授权**；条目 6 需 arch 判）② `DEF-167`（64 条 warning）到期 **2026-12-31** ③ 发版仍按用户 2026-12-07「先不发版」。
- **舰队现状（2026-12-08）**：`rd-infra2` / `rd-fe` / `qa2` 在线（收口后待用户决定是否回收）；`arch-designer` 未拉起。
- **调度口径（沿用）**：同 worktree 多写者须**文件面不重叠 + 各自 pathspec + 各自 `guard:commit-scope`**（本批两会话并行无冲突，已实证）；全仓测试与双构建归 qa 批末串行。
- **环境**：`git@github.com:22` 反复被对端关闭 ⇒ push/fetch 走 HTTPS 或重试（RD 侧均成功）。

## 三、长期环境事实（滚动，跨批有效）

- **GitHub 出网**：HTTPS 间歇 135s 超时 / 偶发 `flush 包` 半包 ⇒ push（含 tag）**重试 2–4 次**，`gh` 侧不受影响；`git@github.com:22` 不通。
- **`gh` token 已补 `workflow` scope（2026-11-23 用户执行 `gh auth refresh -s workflow`）** ⇒ 现可直接改 `.github/workflows/**`；scopes 实测 = `admin:public_key / gist / read:org / repo / workflow`。
- **本机 mise**：全局 `node 24.22.3` **不提供 pnpm** ⇒ 用 `mise exec node@24.22.1 -- pnpm …`；本仓要求的 Node 版本见 `.node-version`（本批新增）。
- **本地栈**：`nao-todo-server` 的 `docker compose up -d`；web dev 用 `setsid nohup` 起（⛔ 不用 tmux 托管），日志 `/tmp/webdev.log`，地址固定 `http://localhost:5173`（后端 CORS 白名单只有 5173/5174）。
- **飞书桥接**：`pi-remote-feishu@0.1.6`，配置 `nao-todo/.pi/feishu.json`（600/已忽略），`setsid` 常驻、日志 `/tmp/feishu.log`；三坑（`allowUsers: []` = 谁都不允许 · `stream-card` 需 `cardkit:card:write` 且权限改动须发版 · `rendering.mode:"text"` 静默）与 `dist/feishu/channel.js` 的 `senderId` 本地补丁（升级会覆盖）见归档。
- **走查载体**：一律本地 dev ↔ 本地后端；⛔ 不用 Vercel 分支预览（有登录墙）。视觉 / 真机走查由用户本人执行，PM 只给可勾选清单。