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
| 434/426        | `docs/tasks-archive.md#batch-434-426`       | 已合并 | 2026-12-08 |
| 376            | `docs/tasks-archive.md#batch-376`           | 已发布 | 2026-12-03 |
| 354            | `docs/tasks-archive.md#batch-354`           | 已合并 | 2026-11-20 |
| 1120-1202 批次 | `docs/tasks-archive.md#batch-hist-1120`     | 已发布 | 2026-12-02 |
| 1120 批次终态  | `docs/tasks-archive.md#batch-prev-terminal` | 已发布 | 2026-11-13 |

> 2026-11-13 之前的完整流水在 `docs/archive/tasks-state-history-2026-11-20.md`（非本台账批次，不入表）。
> 本批执行流水（T853–T860 逐条）在 `docs/tasks-archive.md#batch-exec-1207`。

## 一、当前批次（在制）

- **无活批次**：`434/426` 已于 2026-12-08 合并（`ed74ff05`）。`432/430` 已于 2026-12-08 合并（`1f3e8e3f`）。护栏小批（426 G1/G2 · 423 收敛解 · 428）已于 2026-12-08 合并（`3a8f332e`）。#419 已合并（`9c8d4b37`）；DDD 收敛四批（`515fa5b7`）已收口。开工前先读本文件接续快照 + `docs/reports/2026-12-04-p3a-*.md`（规格 / QA / arch 三份）。
- **批次验收基线（main `515fa5b7`，2026-12-07 QA 实测）**：`vp check` **0 error / 64 warning / 1703 files** · 全仓 `vp test --run` **510 文件（509 + 1 skipped）/ 4170 例（4164 + 6 skipped）/ 0 红** · 八守卫 rc=0 · `guard:kernel` **8 文件 / 236 行 / 19 导出** · `guard:layer-boundaries`（BASE=origin/main）= `assembly 模式 7 / 命中 12 · legacy 0→0` · 移动端红线 **0 行** · `webapp build` + `desktop:build` rc=0。
- **开放 Issue（下一批候选，待用户定序）**：无（`#436` 随本批 `T883` 关闭；`#421`/`#419`/`#423`/`#428`/`#430`/`#432`/`#434`/`#426` 均已关）。

## 观察 / 定时 / 已接受

- **观察｜台账表头逐字 ⇄ oxfmt 冲突（2026-12-07）**：`vp check --fix` 会把 markdown 表格按列宽 padding（`| 任务号     | …`）⇒ 机制 `check` 的「批次索引表头逐字」判据无法同时成立（warn-only、不改 rc，已实测）。本仓不为此关闭 md 格式化；缺陷属机制方（`nao-fleet` 判据宜先 trim 再比对），需其 PM 定。
- **观察｜`'none'` 收窄已复核**：旧「任意字符串 `'none'` 当空」只在 `remindRepeat` 是合法哨兵；污染面 277 对样本中「旧假→新真」= 0（`docs/reports/2026-12-04-p3a-qa-report.md`）。
- **已清｜`DEF-167`**：本批 `T883` 清零 `vp check` warning（**0 error / 0 warning**）；434/426 合并后实测 **39** 条（原 64，移动端 25 条随目录删除消失），到期 **2026-12-31** 前完成。
- **已接受｜P3a 观测 O3/O4/O5**：infra 经深路径引 domain policies（方向合法）· `guard:ddd` 不覆盖 domain→infra（由 `guard:layer-boundaries` 守）· AC11③ 字面判据过紧 —— 只记录，不返工。
- **已接受｜不发版**：P3a 零用户可见变更，未打 tag / 未发 Release；随下一次用户发版一起走。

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

## 四、接续快照（PM 重开用 · 2026-12-08 收口）

- **批次终态**：main = **`ed74ff05`**「移除移动端 + 内核收尾（434 · 426 条目 3/5/6）」。工作区**仅 `docs/tasks-state.md` + `docs/tasks-archive.md`** 在制（回填与归档，随下一批 PR 提交，⛔ 不单开文档 PR）；无在制分支、无打开中的 PR、无 `wip()`。
- **本批落地**：`apps/mobile` + `packages/presentation-react` 整体删除（117 文件 / −15469 行）并清干净引用面（守卫退场 / 豁免清空 / CI / lockfile / 文档）· 新建 `packages/domain-base`（`Entity` + `ViewObjectBase`）· `CheckInWindowPort` 必填注入（`session-renewal` / `checkin-window` 端口化）· `domainSharedDeep` 白名单 5 条 + 四条机械校验 · `countLines` 改逻辑行（内核 **236 → 244**，仍 ≤250）。
- **关单**：`#434` / `#426` 均 CLOSED。**当前开放 Issue = 0**（`#421`/`#419`/`#423`/`#428`/`#430`/`#432` 前几批已关）。
- **长期事实变更**：**移动端已下线**（2026-12-08）⇒ 「移动端红线」条款作废，改为 `test ! -d apps/mobile && test ! -d packages/presentation-react`；CI `check` 实跑 6 道守卫（`guard:mobile-imports` 退场）。
- **未决事项**：① 发版仍按用户 2026-12-07「先不发版」——但 434/426 是**破坏性结构调整**，下次发版必须在 release notes 写明「移动端已下线」② `DEF-167` 与 `DESIGN.md §4` 标题由本批 `T883` 收口。
- **舰队现状（2026-12-08）**：`rd-infra2` / `rd-fe` / `qa2` / `arch-designer` 在线（收口后待用户决定是否回收）。
- **环境事故（2026-12-08 全天）**：`git@github.com:22` 被对端关闭；HTTPS 直连 135–300s 超时。可靠路径 = `http.curloptResolve` 钉可达 IP + token HTTPS（RD 侧执行）；**PM 侧 push 全失败，文档提交一律由 RD 代推**。

## 三、长期环境事实（滚动，跨批有效）

- **GitHub 出网**：HTTPS 间歇 135s 超时 / 偶发 `flush 包` 半包 ⇒ push（含 tag）**重试 2–4 次**，`gh` 侧不受影响；`git@github.com:22` 不通。
- **`gh` token 已补 `workflow` scope（2026-11-23 用户执行 `gh auth refresh -s workflow`）** ⇒ 现可直接改 `.github/workflows/**`；scopes 实测 = `admin:public_key / gist / read:org / repo / workflow`。
- **本机 mise**：全局 `node 24.22.3` **不提供 pnpm** ⇒ 用 `mise exec node@24.22.1 -- pnpm …`；本仓要求的 Node 版本见 `.node-version`（本批新增）。
- **本地栈**：`nao-todo-server` 的 `docker compose up -d`；web dev 用 `setsid nohup` 起（⛔ 不用 tmux 托管），日志 `/tmp/webdev.log`，地址固定 `http://localhost:5173`（后端 CORS 白名单只有 5173/5174）。
- **飞书桥接**：`pi-remote-feishu@0.1.6`，配置 `nao-todo/.pi/feishu.json`（600/已忽略），`setsid` 常驻、日志 `/tmp/feishu.log`；三坑（`allowUsers: []` = 谁都不允许 · `stream-card` 需 `cardkit:card:write` 且权限改动须发版 · `rendering.mode:"text"` 静默）与 `dist/feishu/channel.js` 的 `senderId` 本地补丁（升级会覆盖）见归档。
- **走查载体**：一律本地 dev ↔ 本地后端；⛔ 不用 Vercel 分支预览（有登录墙）。视觉 / 真机走查由用户本人执行，PM 只给可勾选清单。