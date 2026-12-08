# 任务状态（PM 维护，运行时事实）

> 每次派发 / 回执 / 验收 / 抢占后更新本文件；PM 会话重开（`ensure --force`）后**先读本文件重建状态**再继续调度，不依赖历史消息。
> 本文件只记**运行时**任务状态，**已终签批次只留一行 + 提交号**。2026-11-13 之前的完整流水已于 2026-11-20 归档到 `docs/archive/tasks-state-history-2026-11-20.md`（逐字保留，需要追溯时读它 + `CHANGELOG.md` + `docs/prds/` + `docs/adr/`）。

## 批次索引

| 任务号         | 归档锚点                                    | 状态   | 完成日期   |
| :------------- | :------------------------------------------ | :----- | :--------- |
| 421            | `docs/tasks-archive.md#batch-421`           | 已合并 | 2026-12-07 |
| 419            | `docs/tasks-archive.md#batch-419`           | 已合并 | 2026-12-08 |
| 426/423/428    | `docs/tasks-archive.md#batch-guard-1208`    | 已合并 | 2026-12-08 |
| 432/430        | `docs/tasks-archive.md#batch-432-430`       | 已合并 | 2026-12-08 |
| 376            | `docs/tasks-archive.md#batch-376`           | 已发布 | 2026-12-03 |
| 354            | `docs/tasks-archive.md#batch-354`           | 已合并 | 2026-11-20 |
| 1120-1202 批次 | `docs/tasks-archive.md#batch-hist-1120`     | 已发布 | 2026-12-02 |
| 1120 批次终态  | `docs/tasks-archive.md#batch-prev-terminal` | 已发布 | 2026-11-13 |

> 2026-11-13 之前的完整流水在 `docs/archive/tasks-state-history-2026-11-20.md`（非本台账批次，不入表）。
> 本批执行流水（T853–T860 逐条）在 `docs/tasks-archive.md#batch-exec-1207`。

## 一、当前批次（在制）

- **活批次**：`434/426`（见下节）。`432/430` 已于 2026-12-08 合并（`1f3e8e3f`）。护栏小批（426 G1/G2 · 423 收敛解 · 428）已于 2026-12-08 合并（`3a8f332e`）。#419 已合并（`9c8d4b37`）；DDD 收敛四批（`515fa5b7`）已收口。开工前先读本文件接续快照 + `docs/reports/2026-12-04-p3a-*.md`（规格 / QA / arch 三份）。
- **批次验收基线（main `515fa5b7`，2026-12-07 QA 实测）**：`vp check` **0 error / 64 warning / 1703 files** · 全仓 `vp test --run` **510 文件（509 + 1 skipped）/ 4170 例（4164 + 6 skipped）/ 0 红** · 八守卫 rc=0 · `guard:kernel` **8 文件 / 236 行 / 19 导出** · `guard:layer-boundaries`（BASE=origin/main）= `assembly 模式 7 / 命中 12 · legacy 0→0` · 移动端红线 **0 行** · `webapp build` + `desktop:build` rc=0。
- **开放 Issue（下一批候选，待用户定序）**：`#423` 层边界守卫同族绕过（bug）· `#426` P2.1 收尾（内核守卫边界 / `ViewObjectBase` 待搬 / `isUnsetValue` 同源化 / 对象键序判等）· `#419` tasks 写入路径空戳运行期断言（bug）· `#428` 提醒四字段「逐字段混搭」缺独立守卫用例。

## 观察 / 定时 / 已接受

- **观察｜台账表头逐字 ⇄ oxfmt 冲突（2026-12-07）**：`vp check --fix` 会把 markdown 表格按列宽 padding（`| 任务号     | …`）⇒ 机制 `check` 的「批次索引表头逐字」判据无法同时成立（warn-only、不改 rc，已实测）。本仓不为此关闭 md 格式化；缺陷属机制方（`nao-fleet` 判据宜先 trim 再比对），需其 PM 定。
- **观察｜`'none'` 收窄已复核**：旧「任意字符串 `'none'` 当空」只在 `remindRepeat` 是合法哨兵；污染面 277 对样本中「旧假→新真」= 0（`docs/reports/2026-12-04-p3a-qa-report.md`）。
- **定时｜`DEF-167`** 64 条 warning，到期 **2026-12-31**（修 web/presentation 侧 / 续期 / 关闭该类规则）。
- **已接受｜P3a 观测 O3/O4/O5**：infra 经深路径引 domain policies（方向合法）· `guard:ddd` 不覆盖 domain→infra（由 `guard:layer-boundaries` 守）· AC11③ 字面判据过紧 —— 只记录，不返工。
- **已接受｜不发版**：P3a 零用户可见变更，未打 tag / 未发 Release；随下一次用户发版一起走。

## 434/426 · remove-mobile-and-kernel-wrapup

| 任务号  | 状态   | 持有者    | 卡点 | 分支                                 |
| :------ | :----- | :-------- | :--- | :----------------------------------- |
| 434/426 | 待验收 | rd-infra2 | —    | `chore/2026-12-08-remove-mobile-426` |

- **`T878` arch 判定（done）**：`ViewObjectBase` **不进内核**（内核已 19/236，仅余 1 个导出额度，且 `Entity` 需 `dayjs`）⇒ 新建 **`packages/domain-base`**；条目 6 = 22 文件 → 18 清零 + 4 文件 5 条白名单（`query-options`×3 / `unwrap-go-error` / `credential-codes`，理由 = 共同下界），`session-renewal` + `checkin-window` 改 `CheckInWindowPort`（**必填**）；条目 3 原建议「尾换行断言」。
- **条目 3 口径反转（PM 拍板 A，2026-12-08）**：RD 实测 kernel **8/8 无尾换行**，且根 `.editorconfig` `insert_final_newline=false` ⇒ oxfmt **主动删尾换行**，与「必须有 `\n`」硬冲突（`packages/kernel/.editorconfig` 不被识别）。改选 **A：`countLines` = `\n` 数 +（非空且无尾换行 ? 1 : 0）**，删该断言；基线 **236 → 244**（8 文件各 +1，仍 ≤250）。**arch 该条建议作废**，脚本头注释不得再宣称「等价 `wc -l`」。
- **`T879` 删除完成（`e8eecafe`）**：117 文件 / +3539 / −15469；`apps/mobile` + `packages/presentation-react` 两目录消失，`guard:mobile-imports` 整条退场（脚本 + package 脚本 + CI 接线），`MOBILE_REDLINE_ROOTS` / `MOBILE_EXEMPT` / 5 处 `SKIP_PATHS`（清空为 `[]`，用例零删除）/ pomodoro「不得引移动端包」断言（删该条 + 注释）清理；lockfile −288 packages；`vp check` 0 error/1636 files；全仓 506 文件 / 4185 例 / 0 红；双构建 rc=0。
- **`T880` QA 中间复验 = PASS + 4 缺陷**：D1 行尾（3 个 `.mjs` 被 CRLF→LF 整体重写；**更正**：真凶是 `task-01-subtask-inherit.mjs`，`day-view-hit.mjs` 本就 CR=0，QA 报告记错）· D2 README/FEATURES 仍写移动端存在 · D3 PM 把 `AGENTS.md` §9 误判为随移动端失效（`DESIGN.md` §4 约束的是 Web 移动浏览器，仍生效）· D4 `components:167` 校验已删文件 + `pnpm-workspace.yaml` override 理由指 `@lynx-js`。
- **`T881` 四笔（`770c7420` / `d881ffba` / `095f8d4b` / `a6f5f082`）**：D1 CR 恢复（1367/1891/129 与 `origin/main` 相等，diff 各 1 行注释）· D4 override 注释校正 · 条目 5 新建 `packages/domain-base`（17 处 import / 5 包 dep；shared 侧删净；顺带补 `dayjs` 声明）· 条目 6 端口化 + `domainSharedDeep` 五条机械校验（未登记/失效/重复/增条各红）· 条目 3 `countLines` 改逻辑行数（`guard:kernel` 报 **8/244/19**，单行文件计 1 不计 0）。PM 文档（`AGENTS.md` / `DESIGN.md` / `README.md` / `FEATURES.md` / ADR 修订条）已随提交入库。
- **`T882` qa 批末终验（进行中）**。
- **原始派单**：2026-12-08 用户「删除移动端吧，不要了，然后完成 #426」+ 二选一确认（两个目录都删 · `#426` 全做含条目 6）。开工卡 `docs/2026-12-08-remove-mobile-426/kickoff.md`。`#434` = 删 `apps/mobile` + `packages/presentation-react` 并清理守卫/豁免/CI/依赖/文档引用面；`#426` 余项 3/5/6（条目 4 改类名随移动端消失而作废）。

## 四、接续快照（PM 重开用 · 2026-12-08 收口）

- **批次终态**：main = **`1f3e8e3f`**「戳字段坏值兜底 + 层边界守卫改词法解析（430 · 432 第 1 步）」。工作区**仅 `docs/tasks-state.md` + `docs/tasks-archive.md`** 在制（回填与归档，随下一批 PR 提交，⛔ 不单开文档 PR）；无在制分支、无打开中的 PR、无 `wip()`。
- **本批落地**：`#430` converter 非串坏值归 `''` + 每字段一次结构化告警（`parentTaskId` 保留任意非空串）· `#432` 层边界守卫改 **TS Compiler API**（`scripts/lib/collect-module-usages.mjs`；`.vue` 取 `<script>` 块换真行号；语法诊断 / 未闭合 script / 未知 lang / 含 `${}` 动态说明符 **fail-closed**）。守卫成本 433ms → 954ms（CI `check` +≈1.7%）。
- **关单**：`#430` CLOSED · `#432` CLOSED（仅层边界守卫；kernel/barrel/mobile 仍走 `strip-comments.mjs` 掩码文本，**未立项不做**）· `#423`/`#428`/`#421`/`#419` 均已 CLOSED。
- **唯一开放 Issue**：`#426`（P2.1 收尾，余条目 3/4/5/6；条目 4 动移动端**需用户授权**，条目 6 需 arch 判）。
- **未决事项**：① 发版仍按用户 2026-12-07「先不发版」② `DEF-167`（64 条 warning）到期 **2026-12-31** 三选一 ③ `#426` 余项是否开工由用户定。
- **舰队现状（2026-12-08）**：`rd-infra2` / `rd-fe` / `qa2` / `arch-designer` 在线（收口后待用户决定是否回收）。
- **调度口径（沿用）**：同 worktree 多写者须**文件面不重叠 + 各自 pathspec + 各自 `guard:commit-scope`**；全仓测试与双构建归 qa 批末串行。
- **环境事故（2026-12-08）**：`git@github.com:22` 全天多次被对端关闭；HTTPS 直连亦出现 135s 超时。可靠路径 = HTTP/1.1 + token HTTPS（`gh auth git-credential`）；必要时让 RD 代推。

## 三、长期环境事实（滚动，跨批有效）

- **GitHub 出网**：HTTPS 间歇 135s 超时 / 偶发 `flush 包` 半包 ⇒ push（含 tag）**重试 2–4 次**，`gh` 侧不受影响；`git@github.com:22` 不通。
- **`gh` token 已补 `workflow` scope（2026-11-23 用户执行 `gh auth refresh -s workflow`）** ⇒ 现可直接改 `.github/workflows/**`；scopes 实测 = `admin:public_key / gist / read:org / repo / workflow`。
- **本机 mise**：全局 `node 24.22.3` **不提供 pnpm** ⇒ 用 `mise exec node@24.22.1 -- pnpm …`；本仓要求的 Node 版本见 `.node-version`（本批新增）。
- **本地栈**：`nao-todo-server` 的 `docker compose up -d`；web dev 用 `setsid nohup` 起（⛔ 不用 tmux 托管），日志 `/tmp/webdev.log`，地址固定 `http://localhost:5173`（后端 CORS 白名单只有 5173/5174）。
- **飞书桥接**：`pi-remote-feishu@0.1.6`，配置 `nao-todo/.pi/feishu.json`（600/已忽略），`setsid` 常驻、日志 `/tmp/feishu.log`；三坑（`allowUsers: []` = 谁都不允许 · `stream-card` 需 `cardkit:card:write` 且权限改动须发版 · `rendering.mode:"text"` 静默）与 `dist/feishu/channel.js` 的 `senderId` 本地补丁（升级会覆盖）见归档。
- **走查载体**：一律本地 dev ↔ 本地后端；⛔ 不用 Vercel 分支预览（有登录墙）。视觉 / 真机走查由用户本人执行，PM 只给可勾选清单。