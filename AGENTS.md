# AGENTS.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```text
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## 产品定位与界面原则（C 端，2026-09-28 用户确立）

本项目是 C 端消费级应用（任务 / 清单 / 专注工具），**不是后台管理台**。面向用户的界面（尤其对话框、详情、冲突处理）不得带「管理台气质」。

1. **文案说人话**：禁止面向用户裸露内部术语与技术键名（如 `stale` / `OCC` / 败方 / `derivedUpdates` / `name` / `archivedAt` / `revision`），一律映射为用户可读标签与说明（如「云端最新」「我的修改」「归档状态」「更新时间」）。
2. **视觉 C 端化**：避免「表头 + 行 + 网格」表格式排版 ⇒ 卡片 / 分区留白 / 圆角 / 舒展字号 / 更大点击区（列表条目高 ≥40px）；主按钮突出、次按钮弱化；涉及覆盖数据必须给「选择后以谁为准」的安全提示。
3. **信息分层**：列表（左栏）只承载「名称」级信息，冲突类型 / 状态 / 时间 / ID / 字段差异等技术细节一律进详情区；硬约束 = **信息只迁移、不丢失**。
4. **三态可辨性**：颜色 + 符号 + 文字标签**三重冗余**。实测依据：橙 / 红在红绿色盲模拟下 ΔE 7.4 / 9.1（几乎重合），去色后两两对比度全部 <3:1 ⇒ 不得仅靠颜色。
5. **对比度下限**：文本 ≥4.5:1、图形 / 边框 ≥3:1（验收口径，见 `DESIGN.md`）。
6. **状态占位统一**：内容区域的 loading / error / empty **一律用 `LoadingError`**（`packages/shared/components/loading-error`），不得自绘空态 / 错误态；详见 `DESIGN.md` §4.1。
7. **不另创体系**：沿用既有 `nue-*` token 与组件；确需新增 token / 组件 ⇒ 先报 PM。
8. **移动端红线不变**：`packages/presentation-react` 与 `apps/mobile` 不随桌面 / Web 需求改动。
9. **移动浏览器视口与安全区**：视口基（单一基 / 动态优先）、安全区内缩、桌面零变化三条不变量与源级守卫见 `DESIGN.md` §9；⛔ 不以裸静态视口单位作高度基、不用含滚动条宽度的视口单位作宽度基。

出处：2026-09-28 冲突面板视觉走查（T338/T339/T340/T342/T343）；实测证据与设计语言见 `DESIGN.md`。

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

<!-- NAO FLEET START（PM 按 $NAO_SKILLS/.agents/prompts/product-manager.md §七 维护；如需移除，整块删除即可） -->

## nao 舰队接入（2026-09-21）

> 只写「在哪里」；角色级/团队级内容不复制到此处，留在 `$NAO_SKILLS/.agents/`。
> **形态（2026-10-08 起，nao-skill 0.12.0；`0.39.0` 起包名改为 `nao-fleet`；**`0.40.0` 起入口改为 `.pi/nao-fleet.sh` 软链**）**：机制**不再铺进项目** —— 单一事实来源 = npm 包 `nao-fleet` 内的 `$NAO_SKILLS/.agents/`（`$NAO_SKILLS` = **机制包根**，不是项目根，由项目内入口解析注入）；项目内只剩入口 `.pi/nao-fleet.sh`（软链，pi 扩展开机自动铺、关进 `.git/info/exclude`）与 `.agents/skills/` 下项目自有的 skill。**pin 版本见 `.pi/settings.json`**（当前 **0.42.0**；**必须是带版本号的 pin** —— 脱成裸 `npm:nao-fleet` 会静默浮到 latest；⛔ 且**只留一条机制包声明**：shim 取「首个匹配到机制的声明」，同时留着旧 `@nathan33/nao-skill` 会静默命中旧包、新包装了也不生效，且下游自检会因此判不出「有无新版本」，见 2026-11-24 记录）。**⚠️ `0.42.0` 起 pin 与入口都不再入库（上游 T613 默认，2026-12-02 本仓已跟进）**：`.pi/.gitignore` 把 `settings.json` 与入口软链挡住 ⇒ **升级不产生提交**（`.pi/.gitignore` 本身被 root `.gitignore` 的 `.pi/*` 挡住，不入库）；**仓库内的机制版本权威记录改由本条 + `docs/tasks-state.md` 台账承担** ⇒ 每次升级**两处同步写入版本号**，否则版本在仓内不可知。
> **运行前提（`0.28.0` 起，后端只剩 herdr）**：`pi ≥ 1.4.0` + **herdr ≥ 0.9.1**（唯一后端，每角色一个 tab，另需 `herdr integration install pi`）；**tmux 后端已在 `0.28.0` 整层删除** —— `export NAO_TERMINAL=tmux`（或任何非 `herdr` / `app` 的值）会让舰队命令**立刻 `exit 2`** 并提示去掉该变量，`NAO_TMUX_*` 布局开关**一律失效（设了只被忽略、不报错）**；`0.30.0` 起可选 herdr **桌面版**后端（`export NAO_TERMINAL=app`，须先开窗否则 `ensure` `exit 3`；TUI 与桌面版**不共享会话**）。旧的终端窗口 / `--background` / screen 多宿主阶梯已删除（ADR `2026-10-27-strict-tmux-pi`）。旧版用 `--background` / screen 拉起的会话 `status` 看不到、`close` 收不回 ⇒ 先 `screen -ls` 手工清一次。

### 角色与流程（指针）

- 角色清单（单一事实来源）：`$NAO_SKILLS/.agents/roles.yaml`（pm / arch-designer / **uiux-designer** / rd-fe / rd-be / qa / **rd-infra**）—— **共 7 个角色**（`0.23.0` 新增 `uiux-designer`，别名 `uiux` / `ui-designer`，卡 `prompts/uiux-designer.md` **v2**；职责 = 视觉/交互设计评审，与 `arch-designer` 分工：架构选型 vs 界面形态）；`rd-infra` 别名 `infra`，为舰队 v0.9.0 新增的「工程基座」角色（卡 `$NAO_SKILLS/.agents/prompts/infra-engineer.md` · 清单 `$NAO_SKILLS/.agents/checklists/rd-infra.md`）
- 角色卡 `$NAO_SKILLS/.agents/prompts/<role>.md`｜公共规范 `$NAO_SKILLS/.agents/common/`｜交付核对清单 `$NAO_SKILLS/.agents/checklists/`｜按需技能 `$NAO_SKILLS/.agents/skills/`｜模板 `$NAO_SKILLS/.agents/templates/`
- 舰队拉起与自检（**经入口 `.pi/nao-fleet.sh`** —— 0.40.0 起入口是软链，直指机制包内 shim 真身；旧的 `.agents/scripts/nao-fleet.sh` 已移除）：`./.pi/nao-fleet.sh check | status | ensure <role>`；`status` 在本机**不可靠**（pi 进程 argv 被清空，`pgrep --name` 恒失配）→ 在线判定以 `intercom list` 为准
- **机制能力指针（`0.20.4`–`0.26.0` 增补；本段只写「在哪」，细则看上游发版说明）**：① **`ensure --card <项目内 .agents/prompts/x.md> [--as <后缀>]`（`0.21.0`，MINOR）** —— 项目自有角色卡与 6 个常驻角色**同等托管**（进舰队布局 · 出现在 `status` · 可 `close` 回收）；卡限 `<项目>/.agents/prompts/<名字>.md`（普通 `.md`、≤256 KiB），名字须 `^[a-z0-9][a-z0-9_-]*$`、≤32 字符，且**不得与常驻角色撞名或抢前缀**（`qa-*` / `nao-*` / `subagent-*` 被拒），`--as` **只改后缀**；卡被删 / 改名后会话进 `status` 的「角色未识别」节（该节不给回收命令）；用法见 `$NAO_SKILLS/.agents/skills/nao-fleet/SKILL.md` ② **`ensure` 拉起后立即返回（`0.20.4`，实测 60.5s → 0.6s）**，成功时**新增一行就绪提示**（提示用 `status` 看在线状态；其余输出行内容与顺序不变）③ **`status` 归属判定改用 pane 工作目录（`0.21.1`）** —— 名册（intercom）抖动时本仓会话照常判定并给 `close` 命令，两路都拿不到才显示「归属不可判定」⇒ 上条「`status` 不可靠」只指**在线判定**，**在线仍以 `intercom list` 为准**
- **角色卡 / 清单版本（pin `0.42.0` 注入）**：PM 卡 **v47** · QA 卡 **v19** · arch **v16** · rd-fe **v18** · rd-be **v17** · rd-infra **v11** · uiux **v7**（`0.39.0` 起角色卡改用全称文件名：`product-manager.md` / `architecture-designer.md` / `test-engineer.md` / `frontend-developer.md` / `backend-developer.md` / `infra-engineer.md`，清单为 `architecture-designer.md`，映射见 `roles.yaml`）；**清单项数以 `grep -cE '^- \[ \]' .agents/checklists/<x>.md` 现场为准**（`0.42.0` 实测：pm **76** · qa **27** · rd-fe **38** · rd-be **22** · rd-infra **31** · arch **25**）⇒ 本条**只记口径、不再写死计数**（旧写法反复漂移；`0.20.4` 起「计数类数字必须用一条命令自证」同样适用）。**计数自证口径**：`files=` 读 `fleet check` 输出 · 用例数读 `tests/README.md`「计数可见」（`run.sh --list | tail -n +2 | wc -l`，**不得以最大编号推断**）· 清单项数用 awk 统计 `^- \[ \]` 行（`0.42.0` 实测 pm 76 / qa 27 / rd-fe 38 / rd-be 22 / rd-infra 31 / arch 25）
- **tmux 布局开关 —— 已随 tmux 后端一并删除（`0.28.0`）**：`NAO_TMUX_LAYOUT` / `NAO_TMUX_MIN_PANE_WIDTH` / `NAO_TMUX_MAIN_WIDTH` **不再有任何效果**（设了只被忽略、不报错），`fleet check` 也不再出「tmux 布局」节；herdr 下「1 仓 = 1 workspace、1 角色 = 1 tab」，窗口太窄请调 herdr 的 `[server] headless_cols/headless_rows` 或换更大显示面 —— **不再有「切布局」这条路**
- 运行时任务状态（PM 维护）：`docs/tasks-state.md`；需求与决策留痕：`docs/prds/`、`docs/adr/`；**缺陷池（单一登记源，PM 维护）：`docs/reports/defect-pool.md`**
- **任务完成协议（0.18.6 起）**：`$NAO_SKILLS/.agents/skills/task-completion.md` —— DoD 四类 / 维护型补充判据（**`exit 0` ≠ 完成**：`npm audit` 与 `install-scripts` 须各自决策）/ 遗留项**三出口**（关闭 · 接受含到期日 · 转办；零遗留显式写「无」）/ 分级复盘；回执新增 **`遗留：`** 字段（模板 `$NAO_SKILLS/.agents/checklists/comm-templates.md`）
- **角色 agent 运行时注册（0.18.5 起）**：包内扩展 `$NAO_SKILLS/.agents/extensions/nao-role-agents.mjs` 在 `session_start` 把 6 个角色卡注册为 pi-subagents agent（`nao-<role-id>`，与舰队会话**同卡同锚**；逃生阀 `NAO_ROLE_AGENTS=off`）⇒ 会话内子代理可直接 `agent: nao-qa` 等；**需会话重启后生效**

### 机制衔接

- **验证分工（2026-09-25 用户定）**：**代码逻辑测试由舰队角色负责**（单元/集成/探针/变异/失败演练——即「可自动化、可复现、可给数字」的一切）；**视觉 / UI / 真机走查由用户本人执行**（含打包后的桌面端观感、交互手感、Toast 观感、多端外观一致性等）⇒ **PM 不派「人工烟测 / 人工走查」类任务**（`T184` 时期的此类建议作废）；交接时 PM 须给出**可勾选的视觉验证清单**（前置：服务端/客户端部署到位），由用户勾选回报。**走查载体（2026-11-01 用户定）：一律用本地** —— PM 在需求分支上起本地 dev：`pnpm webapp dev` ⇒ `http://localhost:5173`，**API 走本地后端 `http://localhost:3302/api`**（`.env.development` 默认值，**不要**再覆盖成生产 API）；前置 = 本地栈已起（`nao-todo-server` 的 `docker compose up -d`，见 `M20261101-jwt-secret`）。**本地 dev 服务的起停与排障（2026-11-01 用户定；同日修正起法；2026-11-23 随 `0.28.0` 删 tmux 后端改写为后端无关口径）**：⛔ **不要用终端复用窗口/pane 托管 dev 服务** —— 原实测（2026-11-01，tmux 时代）发现舰队 `ensure`/`close` 调整布局会连带清掉非托管窗口，**两次**（窗口消失、日志随 pane 一起丢）；`0.28.0` 起 tmux 后端已删，结论按后端无关方式保留：dev 服务**不放在任何被舰队管理的 pane / tab 里**。改用**脱离会话的后台进程**：`cd apps/web && setsid nohup pnpm dev --host 0.0.0.0 > /tmp/webdev.log 2>&1 < /dev/null &`（`setsid` 使其独立于会话，舰队操作不再影响） —— **必须绑 `0.0.0.0`**（默认只绑 `::1`，部分浏览器打不开 IPv6 回环）、**日志固定落 `/tmp/webdev.log`**（窗口一消失日志随之丢失，曾因此查不到死因）。**访问地址固定用 `http://localhost:5173`**：后端 CORS 白名单只有 `localhost:5173|5174`，用 `127.0.0.1:5173` 页面能开但**接口会被拦**（实测无 ACAO 头）。**10 秒排障**：`ss -ltn | grep 5173`（有没有监听）→ `tail -30 /tmp/webdev.log`（报什么错）→ `pgrep -af 'pnpm dev'`（进程还在不在，不在=已退出；tmux 后端删除后不再有「窗口」这一层）。 **分工口径**：**本地 dev ↔ 本地后端**（测试数据、可随便点）；**Vercel 预览 ↔ 生产 API**（只读观感复核）。**⛔ 不再用 Vercel 分支预览做走查**（受 Vercel Authentication 保护，实测 302 登录墙，打不开）。
- **PM 关键节点主动推送**（2026-09-25 用户批准，最小方案 / 常驻能力）：**`$NAO_SKILLS/.agents/scripts/qq-notify "文本"`**（**机制包内、随 pin 版本化、可审计**；另支持 `--config <path>` / `QQ_NOTIFY_CONFIG` / `-h|--help`；**若机制包不可用 ⇒ 回退 `~/.pi/agent/bin/qq-notify "文本"`**；该文件是 Node 脚本，见下「调用形式」）—— QQ 官方机器人**主动消息**（默认收件人 = 配置 `ownerOpenId`；可选 `--to <openid>` / `--dry-run`；退出码 **0** 成功 / **1** 参数或配置错 / **2** 取 token 失败 / **3** 发送失败）。**调用形式（2026-09-25 实测教训，⛔ 勿踩）**：该文件是 **Node** 脚本，首两行加 **shell 转交守卫**（`#!/bin/sh` + `//bin/true; exec node "$0" "$@"`，mode `775`）⇒ **即使被 `bash` / `sh` 调起也会自动 `exec node`**（`bash` / `sh` / `node` / 直接执行 **四种形式实测均 rc=0**）。**仍推荐** `node "$NAO_SKILLS/.agents/scripts/qq-notify" "文本"`（或直接执行该文件）；**`bash <Node 脚本>` 仍不推荐** —— 加固前它会**把脚本内的文档注释当 shell 解析**（`*` 被 glob 展开、注释里的 `echo "文本" | qq-notify …` 变成**真实命令**）⇒ **0.9.2 之前实测已触发意外发送**；0.9.2 起由守卫兜住，但**不要依赖兜底**。**仅用于关键节点**（批次进度汇总 · 验收结论 · 发版或合并完成 · 异常与阻塞），**禁刷屏**。**当前 `sandbox: true`（用户已决定不切正式环境）** ⇒ 受沙箱与「主动消息」配额限制，失败以非 0 退出码 + 错误体回报。实现 = 读 `~/.pi/agent/pi-agent-qqbot.json` → `POST bots.qq.com/app/getAppAccessToken` → `POST {sandbox|prod}.api.sgroup.qq.com/v2/users/{openid}/messages`（体 `{content,msg_type:0}`，**不带 `msg_id` = 主动消息**）。
- 代码结构检索（**2026-10-29 更新：CodeGraph 已恢复可用**，nao-skill **`0.20.0`** 起口径为**三段阶梯**）：**三者齐备** —— 插件 `@sean_pedersen/pi-codegraph`（全局 `~/.pi/agent/settings.json` 已声明）· CLI `codegraph 1.6.2`（在 PATH）· 本仓 `.codegraph/` 索引（2026-10-29 `codegraph init`：1387 文件 / 17,512 节点，**不入库**）。用法：**① 原生入口 `codegraph_explore`**（一次拿相关符号源码 + 调用路径，替代 grep+cat 多轮）→ **② CLI**（`query` / `context` / `node --file <f> --offset/--limit` / `callers` / `callees` / `impact` / `affected`）→ **③ `read --offset/--limit` 行段 + 全仓 grep 穷尽清点**。**禁 `cat` 全文**永久有效。索引维护：`codegraph status`（`Pending Changes` **不影响可用性**，提交前 `codegraph sync`）；`fleet check` 的 codegraph 行**永不进退出码**（默认 2 行摘要，`-v` 才查新鲜度）；舰队会话由 `ensure` 自动注入 `CODEGRAPH_TELEMETRY=0`。⚠️ 边界：① 已建索引的仓内跑**非会话 `pi` 动作**（`pi list` / `pi install`）可能留孤儿 daemon（≈177MB RSS）⇒ 用 `( cd /tmp && pi list )`，已泄漏用 `codegraph daemons` 手工停（nao 不代杀）；② 插件副产物 `.pi/APPEND_SYSTEM.md` 已在忽略面（需清理时手工 `rm -f`）；③ 影响面结论仍须标注口径（图谱不覆盖动态加载如 `import.meta.glob`）。细则：`$NAO_SKILLS/.agents/skills/codegraph.md`
- UI 令牌 / UX playbook：本项目**尚未实例化**，模板见 `$NAO_SKILLS/.agents/templates/frontend-ui/`

### 命令纪律

- 校验与构建：`vp install` → `vp check`（格式 + lint + 类型）→ `vp test`；`pnpm run guard:ddd`（领域隔离 + **domain 禁引 `@nao-todo/shared/components`**）；**`pnpm run guard:mobile-imports`**（**移动端红线守卫** —— 移动端禁引 `persistence-local`/`persistence-sync`）**；**`pnpm run guard:barrel-imports`**（**导入面可解析性守卫** —— 覆盖 `.vue` 的 **type-only 导入**，补 `vp check` 盲区；纯静态 0.6s）**；**`pnpm run guard:gate-pathspec`**（**门禁 pathspec 存在性守卫** —— 防「**路径写错 ⇒ git 静默忽略 ⇒ 门禁恒 0**」；文档若确需引用错误路径示例 ⇒ 该行加 `<!-- gate-pathspec:ignore -->` 跳过校验）；**`pnpm run guard:test-location`**（**测试文件位置守卫** —— `apps/**`+`packages/**` 下 `*.test.ts|*.spec.ts|*.test.tsx|*.spec.tsx` 必须在 `__tests__/` 目录内；排除移动端两处（红线）与构建产物；纯静态 **0.071s**；2026-09-29 新增）；`pnpm run desktop:build`、`pnpm webapp build`；⚠️ **`desktop:build` 只产出 `apps/desktop/out/`（electron-vite build），可运行的本地包需再跑 `apps/desktop/node_modules/.bin/electron-builder --dir`**（= `dist:dir` 去掉 icon 步）—— 2026-10-27 两次把「编译通过」误当「可运行产物已更新」；**需要对照/回归时的构建一律在 `git worktree` 固定提交里做**，避免把在制改动打进包
- **（原「`.agents/**` 必须保持 LF + `roles.yaml` 缩进 2/4」硬规则 —— 已随机制迁入包内而作废，2026-10-08）**：0.12.0 起项目内 `.agents/` 只剩转发入口（shim）与项目自有 skill，**不再存机制副本** ⇒ 该文本契约（含 awk 解析器所需的 `roles.yaml` 缩进 2/4 与 EOL 全 LF）的**唯一事实来源与守卫都在机制包内**（`fleet check` 的「文本契约」分组校验 `$NAO_SKILLS/.agents/**`，包内不合规即 rc=1）。项目侧**无需**再手工维护 EOL/缩进；`.agents/**` 仍在 `vite.config.ts` 的 `fmt.ignorePatterns` 内（不归 oxfmt 接管）。
- **测试提速纪律（2026-09-23 新增，PM 维护）**：① **分级跑** —— 迭代期只跑**受影响文件/子包**（`pnpm exec vp test <paths>`），**全仓 `vp test --run` 只在批末**跑；② **禁并发跑全仓** —— **同一时刻只允许一个会话跑全仓门禁/全仓测试**（多会话并发跑会互相抢 CPU ⇒ 实测全仓耗时 **82s ↔ 156s** 抖动的主因）；③ 全仓耗时基线：**148 文件 / 约 82–156s**（随机器负载波动）；④ **配置现状**：`vite.config.ts` 的 `test` 为 vitest 默认（无 pool/maxWorkers/isolate 调优），提速剖析见 `T118`（qa，先测量后给方案） ⑤ **全仓门禁的「洁净前提」（2026-11-10 新增，出自 B 批 `t671 Z1` 假 flake）**：跑全仓 `vp test --run` 前必须确认 ① **工作区无他人未提交改动** ② **无并发测试进程**（`pgrep -af vitest`）。同 worktree 并发跑会共享 `.vite`/vitest 缓存并读到对方在制文件 ⇒ 实测出现过一次性假 flake（`t671 Z1`），随后**单独全仓 ×2 + 该例定向 ×15 = 17/17 绿**。⇒ **并发下的红不算红，也不得当作干净基线**（对角色的门禁回执同样适用）。
- **测试提速实测结论（2026-09-23，qa `T118`，详见 `docs/qa/2026-09-23-test-speed-profiling.md`）**：**最快单文件验证 = `pnpm exec vp test --run <test 路径>`（实测 4.8s）**；`--changed`（10.1s）/ `related --run <src>`（16.1s）都更慢 —— 改 src 用 `related --run`，但 ⚠️ **barrel 盲区**（仅经 `packages/*/index.ts` 间接可达的 src **返回 0 文件** ⇒ 必须 grep 兜底）。套件是**聚合工作量**驱动（聚合 243.5s ÷ wall 90s ⇒ 并发 2.7/3 ≈90% 利用率）⇒ **加 worker 无益**；**真跑测试仅占 3%，主成本是 `import`**（根因：内部包 barrel `export *` × `isolate:true` ⇒ 每文件重付整个 infrastructure 层 ≈2.6s）；`packages/infrastructure` 的 **top 8 文件占全仓测试量 75.4%**，`persistence-local/__tests__/local-repos.test.ts`（24.29s）是**唯一关键路径**；jsdom **固定税 ≈0.82s/文件 × 65 ≈ 53s**（是「环境搭建」非「测试慢」）。**已证无效/有害（勿重复试）**：`--pool=threads`（+4%）· `--maxWorkers=4`（+10%）· 全仓 `--no-isolate`（−36% 但 **37 红/9 文件泄漏**）· `--changed` 追速度 · 在 `css?raw`/CSS 上优化 · 并发跑全仓 · **「拆分超大测试文件以降全仓 wall」**（**T119 实测：全仓 90.0s→92.7s = +1%，证伪 T118 方案#2**；但对「**受影响面迭代**」有效：关键路径 **24.3s→10.1s（−58%）**、4 文件合跑 **−46%**）⇒ **拆分只为迭代速度，不为全仓 wall**（套件是聚合工作量驱动，拆分新增 ~10s 聚合固定成本）。 **「测试侧改深路径导入」（T120a）实测 = 不做**：受控探针证实 barrel 确实贵（`shared` import **2.07–2.79s** vs 深路径 **53–88ms**），但**真实收益 <0.3%**（真可受益面仅 **4 个 `packages/domain-task` 包内测试** ≈ ≤0.5s wall）—— 根因：**生产侧仍引 barrel**（shared：infra 29 / presentation 112 / web 93 / desktop 5）⇒ **测试侧深导入消不掉已被生产闭包拉入的 barrel** ⇒ **唯一真杠杆在生产侧**（见 `T122` W1+W2）。⚠️ **方法论**：单跑曾显示 −4.5s，**stash 3× 对照后证实为冷缓存假象** ⇒ **提速结论必须多次对照，单跑不可用**。 **最终实测（`T122` 生产侧收窄 W1+W2，commit `92c153b2`，已保留）**：**硬指标** —— 关键闭包 **ΣVue SFC 68 → 0**（`persistence-sync/sync-service` 317/68→**165/0**；`apps/web/.../offline-prerequisites` 392/68→**40/0（−90%）**；desktop binding −55%；`@nao-todo/infrastructure` 桶 **−39%**）· **import 聚合 −11~~13%（−6.7~~−8.2s）** · 全仓 `vp test` **151 文件 / 1254 例 / 0 红**；**wall −1.4~−2.6s**（跨在阈值上 ⇒ 因 82–156s 噪声带 + jsdom 固定税**不可判**）⇒ **判据更正：以硬指标（import 聚合 / 模块图）为准，wall 不作判据**。**W2 的 14 个测试 mock 注册是「生产改深路径后 barrel `vi.mock` 失效」的必要连带**（否则测试失效/漏测），**非范围扩大**。 **「前后对照」测量纪律（2026-09-23 新增，qa `T125` 教训）**：**对照类测量（提速 / 体积 / 任何 pre-post 比较）必须用 `git worktree` 固定 commit 检出后构建/运行**（`git worktree add /tmp/x <commit>`），**禁止直接在主工作区构建** —— 否则其他 worker 推进 HEAD / 写入工作区时，**测到的会是别人的在制代码，口径会漂**；测完 `git worktree remove`。**`T125` 实测（生产 bundle 对照，报告 `docs/qa/2026-09-23-t122-production-bundle-compare.md`）**：**W1/W2 在生产侧无体积收益**（web **+845 B / +0.015%**、desktop **+18 B**、首屏同幅微增）⇒ **ADR §8 未过项② 可关闭、ADR §0 Q2「生产侧 ≈0（Rollup tree-shake）」由推定升级为实测确认**；唯一可测的结构收益 = **web bundle 模块数 1200 → 1183（−17，全为 `renderedLength=0` 纯 re-export 桶）**；chunk 有**搬家**（≈41 KB 模块 `offline`→`hooks`，均在首屏 preload 名单内 ⇒ 首屏构成不变）。**可信度加固**：同 commit 两次构建**逐字节相同** + **受控 A/B（回退 T122 生产改动后重建 ⇒ 与 pre 逐字节一致）** ⇒ 差异**只**来自生产改动、**14 个测试 mock 对产物零影响**。⚠️ **副作用**：chunk 哈希变化 ⇒ **已缓存用户需重下 ≈120 KB**（发布策略问题，一次性）。
- **会话收窗纪律（2026-09-23 新增，用户要求）**：**关会话前必须先确认该会话未在跑 turn** —— ① 先看是否已回**终态回执**（`[编号] done`；**未回执不得关**）；② 再 `herdr agent read --source visible <pane/agent>`（或 `herdr pane read --source visible <pane-id>`）看末 5 行状态行（**收紧动作 = `./.pi/nao-fleet.sh close <名>`，闸门：在跑 turn / tasks-state 未推进 ⇒ 拒绝，`--force` 跳过**）：**出现 `Working` / spinner = 正在跑 turn ⇒ 等它停**；③ 关前顺手确认其产物已落盘（`git log` 有提交、工作区干净、dev server / 探针已停），**避免丢失在制工作**
- **前端验证纪律（2026-10-23 用户批准 · 出自 `T521`/`T522` 两次真事故，PM 维护）**：① **`:deep()` 必须写在 `<style scoped>` 顶层** —— 写进嵌套块会被展开成「父选择器 + `[data-v]` 目标」而**静默失效**（不报错、样式不生效，只能靠肉眼看出）；② **断言「框架/公共组件是否透传标记、是否按预期分配尺寸、内部类名是否存在」必须用真实组件挂载 + 打印实测值** —— stub 只能证明自己写的模板（反例：`nue-dialog` 上的 `:class` **被 nue-ui 完全丢弃**，前三轮窄屏 CSS 全是死代码；正例：`nue-button__text` 确实存在）⇒ **stub 结果与静态推断不算证据**，PM 验收同类结论同样适用。
- **「判据必须有观测量 + 边界值」纪律（2026-11-11 新增，出自 A 档 `T706`→`T708` 的两次误判）**：一个不变量若只用「0 条 / 不出现 / 不发生」这类**行为等价**方式断言，就可能被**上游另一道筛子兜住**而变成「不可杀」假象 —— 实测两次：①「收集箱 3 轮 0 条」杀不掉「删归一」（内容没变时归不归一都是 0）⇒ 必须补**带真实变更**的 `fields` 精确断言；②「记录层预筛存在」不可观测 ⇒ 必须断言 `cryptoService.decrypt` **调用数 = 0**。另加一条：**分页 / 限幅类判据必须覆盖边界值**（`hasMore` 用 7 条测不出 `>`→`>=`，用**恰好一页**才杀得住）。⇒ **规则**：新增筛子 / 分页 / 限幅 / 淘汰时，用例必须同时给「可观测代价」（调用次数、解密次数、删除条数、耗时）与「边界值」两样；**变异跑不出红时先怀疑判据缺维度**，而不是宣布「结构性不可杀」。
- 提交纪律：**精确 pathspec**，禁 `git add -A`；**机制形态的入库/忽略面** —— 入库：**机制文件零项**（`0.42.0` 起 `.pi/settings.json` pin 与入口软链都属本机声明，`git rm --cached` 已执行，见上条）；忽略：`.pi/settings.json` + `.pi/nao-fleet.sh`（由 `.pi/.gitignore` 挡）· `.pi/.gitignore`（root `.gitignore` 已挡）· `.agents/.nao-obsolete/`（本地回滚备份，BR4 不入库）· `.codegraph/**` · `.pi/*`（含 `.pi/APPEND_SYSTEM.md` 与 `.pi/npm/`）；**0.40.0 起 `.agents/scripts/nao-fleet.sh` 与 `.agents/.nao-version` 已移除，不得再新增（迁移：`npx nao-fleet migrate`）；`.agents/.nao-migrated` 已废弃、不涉及；`0.42.0` 升级要做的一次性两步迁移 = `npx nao-fleet init`（建 `.pi/.gitignore`）+ `git rm --cached .pi/settings.json`**
- pre-commit 钩子 `vp staged` 会执行 `vp check --fix`：**以 `markdown` 为语言标记的代码围栏，其内部列表会被按 `.editorconfig` 的 `indent_size = 4` 重排**（曾静默改写 PRD 的冻结格式基准）。需原样保留缩进的示例，请用 `text` 作为围栏语言标记
- **「全范围门禁」= 本项目交付验收的完整口径（舰队角色卡所引用的就是本节，2026-09-23 新增）**：① `pnpm exec vp check`（格式 + lint + 类型，须 **0 error**）；② **全仓** `pnpm exec vp test --run`（**非子目录**；须报**文件数 / 例数 / 红数**）；③ `pnpm run guard:ddd`（领域隔离，exit 0）；④ `pnpm exec vp run webapp build` 与 `pnpm run desktop:build`（均 exit 0）；⑤ 移动端红线 `git status --porcelain -- packages/presentation-react apps/mobile` = **0**；⑥ **`pnpm run guard:gate-pathspec`**（**门禁 pathspec 存在性**，exit 0 —— 防「路径写错 ⇒ git 静默忽略 ⇒ 门禁恒 0」，2026-09-23 新增）。⑦ **`pnpm run guard:barrel-imports`**（**导入面可解析性**，exit 0 —— 覆盖 **`.vue` 的 type-only 导入**，补 `vp check` 的盲区（`TS2305` 场景），2026-09-23 新增）。⑧ **`pnpm run guard:mobile-imports`**（**移动端红线**：`packages/presentation-react` / `apps/mobile` 禁引 `persistence-local` / `persistence-sync`（拖入 **Dexie**），exit 0，2026-09-23 新增）。⑨ **`pnpm run guard:test-location`**（**测试文件位置**：测试文件须位于 `__tests__/`；排除 `apps/mobile` / `packages/presentation-react`（红线）与构建产物；exit 0；**2026-09-29 新增**，已接入 CI `check`）。**（⑥⑦⑧ 为用户 2026-09-23 确认保留项；⑨ 为 2026-09-29 新增）**。**worker 回执口径（2026-09-23 精化，测试提速）**：worker **只跑/只报「受影响面 + 其依赖包」**（须给**精确数字/退出码**；**不得**只写「pass」；**只跑子目录而不说明面不算回执**）——**全仓 5 项由批末 PM/qa 统一跑 1–2 次，作为硬闸门**（PM 默认不重复跑 worker 已跑的项，仅异常时复跑/抽查）。**若批末全仓转红 ⇒ 定位到谁的面谁返工。**
- **提交纪律（2026-09-23 精化，承接上条 `paths` 要求）**：`git add <pathspec>` **只决定「进 index」**；**裸 `git commit` 提交的是整个 index**，会把他人已 `git add` 但未提交的改动一并带走（本项目 2026-09-23 发生过一次）。⇒ 只提自己文件时用 **`git commit --only <paths>`**，且**提交前必须 `git diff --cached --name-only` 核对 index 实际内容**；其他写者有 staged 未提交改动时，**等其提交完成再提交**（同 cwd 单写者）。
- **共用工作区提交纪律（2026-11-11 新增，出自 A 档 `T706`/`T707` 事故）**：⛔ **提交前必须 `git status --porcelain`**；若存在**不属于本次 pathspec 的、tracked-but-unstaged 的改动（`M`/`MM` 状态）** ⇒ 必须等其 owner 提交或先 ping，**不得直接提交**（`git stash create` 默认**不含 untracked**，故 untracked 探针风险较低但提交后仍要核它在不在）。理由：`vp staged` 钩子（lint-staged）提交时按**整棵工作树** `git stash` → `vp check --fix` → 恢复，**不是按 pathspec** ⇒ 同刻他人**未提交**改动会被卷进这个循环且恢复阶段可能不回来（实测：2026-11-11 一名 worker 的两个 `t706-*` 改动被清掉，仓内至今留 2 条 `lint-staged automatic backup` stash、可用 dangling commit 恢复）。⇒ 原「其他写者有 **staged** 未提交改动时等其提交」只覆盖 staged，**本条补 unstaged**。**⛔ 禁为规避该风险用 `--no-verify`**（等于把「可能丢别人改动」换成「本次失去格式/Lint 门禁」）。提交后若 `git stash list` 残留 `lint-staged automatic backup` ⇒ **报 PM，不自行 drop**。登记 `DEF-160`（P2 工程基座；根治属上游 `vite-plus`/`lint-staged`）。
- **提交前自动预检（T778 / `DEF-160` 的可执行防线）**：跑 **`pnpm run guard:commit-scope`**（`0` 无阻断 / `1` 有 tracked 未暂存改动会被 `vp staged` 整树 stash 卷走 / `2` 用法错误；`--allow <pathspec...>` 声明本次提交范围、`--json` 机器可读）—— 有阻断项时先等 owner 提交，或 `git stash push -m "<编号>: 暂存" -- <路径>`（恢复后 `git stash pop`）。
- **临时探针 / 夹具**必须放在**仓库外**（`/tmp/<name>/`）或**跑完立刻删除**，⛔ 不得留在工作区：2026-11-13 实测一次——某 worker 的 `.t717-render-probe/`（含 Chromium `profile-*/...json` 9 个文件）留在工作区 ⇒ **全仓 `vp check` rc=1**（格式门禁被无误判的另一面：假红），且 `git status` 长期脏、干扰他人的提交纪律检查。⇒ 收尾前必查：`git status --porcelain` 只应剩「本次要提交的文件」。
- **探针几何类判据的两条硬前提（2026-11-13 实测，两次「本地绿 / CI 红」）**：① **CDP 新 target 必须先 `Page.bringToFront`**（必要时 `Emulation.setDeviceMetricsOverride`）—— 否则 headless=new 下新页面**无布局视口**，`clientHeight/scrollHeight` 全为 **0**，而 DOM 查询与 `.click()` 仍正常 ⇒ 几何断言会**静默**得出「元素不存在 / 没有滚动容器」的假结论；② **判据不得硬编码 rem 换算后的 px**（如把 `max-height: 6.5rem` 写成 `toBe(104)`）—— 根字号随环境变化即脆。正确写法 = **从 `getComputedStyle` 取值** + 断言性质（`clientHeight === min(scrollHeight, capPx)` 且 `scrollHeight > clientHeight`）+ **夹具必须保证溢出**（`scrollHeight > capPx`，否则该例该红而不是静默通过）。⇒ 凡几何/滚动类探针，**先断言「窗口活着」（clientHeight > 0），再断言被测性质**。
- **机制发布形态与完整性判据（0.12.0 起，取代原 sha 判据）**：机制**不再铺进项目**，单一事实来源 = npm 包 `nao-fleet` 内的 `$NAO_SKILLS/.agents/`；项目内只有一个入口软链 `.pi/nao-fleet.sh`（指向包内 shim），无机制副本。**旧判据（「项目内 `.agents/**` 与上游逐字节 sha 一致」）已失效**（项目内不再有机制副本）；**新判据 = 以 `.pi/settings.json` 的 pin 版本为准**（`pi install/update` 据此物化到 `.pi/npm`；入口是软链且目标路径不含版本号 ⇒ 升级后自动指新版；需要重建时用 `nao-fleet init`（幂等））。**物化 / 离线纪律**：fresh clone 无 `.pi/npm` ⇒ **先显式物化** `pi install -l --approve npm:nao-fleet@<pin>`，再可 `PI_OFFLINE=1`；机制包缺失时 shim **`exit 2` + 单行 `DEGRADED:`**（不静默）并给可复制恢复命令。**⛔ 不得为过 fmt 而格式化包内资产**（包以上游原始形态发布；类型安全由上游 `check:agents` strict `tsc` 把关）。
- **行尾（EOL）约定与 `.gitattributes`（2026-10-01 用户批准 · 跨 Windows/Linux 加固）**：本仓 `.gitattributes` = **`* -text` + `/AGENTS.md text eol=lf`** —— ① **`-text`** 关闭 git 自动行尾转换，**保持既有 CRLF 基线零改动**（本仓 docs/代码多为 CRLF，抽样 1622 文件中 1501 个含 CR）② **`/AGENTS.md` 必须根限定**：裸 `AGENTS.md` 会**同时匹配 `apps/mobile/AGENTS.md`**（库内 CRLF）⇒ 归一会**触碰移动端红线**（实测：本机 `git status` 因 stat 缓存看不出，**fresh clone / CI 会报 `M apps/mobile/AGENTS.md`**）。⛔ **禁止**改成 `* text=auto eol=lf`（会把 1501 个文件一次性归一 ⇒ **基线变更级**大 diff，须走明确基线变更流程 + 通知全下游）。**能力边界（重要）**：`vp check` **能拦** EOL 不一致（实测 `vp fmt --check` 与 `vp check` **均 exit 1**）并**能修**（`vp fmt --write` 按 `.editorconfig` 归一），但**管不到 git 传输层** —— Windows `core.autocrlf=true` 时 checkout LF→CRLF、commit CRLF→LF 仍会漂移（对本仓 CRLF 基线是**隐形漂移**：`git status` 干净且 `vp check` 看不出）⇒ **两者互补，不可只靠其一**。**模拟 Windows 验收法**：`git -c core.autocrlf=true clone` ⇒ `git status` 干净 + 关键文件 CR 计数正确（根 `AGENTS.md`=0、`apps/mobile/AGENTS.md`=25、docs 仍 CRLF）+ 无实质改动往返提交后 `git diff` 为空。**执行纪律**：改 `/AGENTS.md` 类规则后必须跑「模拟 Windows」验证，**不得只看本机 `git status`**（stat 缓存会掩盖）。
- **发版说明写作规范（2026-09-30 用户要求；2026-10-01 随上游 `nao-skill@0.11.0` 更新）**：**每次发版的 Release 说明必须包含面向用户的「本次更新」段并置于最前**（GitHub Release 正文与仓库 `docs/releases/vX.Y.Z.md` 顶部一致），措辞遵守本仓 C 端「**说人话**」原则：
    - ⛔ **不得出现内部术语/编号**：`DEF-xx` / `Txxx` / 提交哈希 / `aria-disabled` / `dirty` / 文件名 / 测试例数 / 守卫名 等一律**移入末尾「技术细节（可略过）」段**或链接仓库文档，**不得出现在面向用户的正文**。
    - **建议结构**：一句话概括 → **✨ 更好用了** → **🐛 修好了** → **⚠️ 请留意（行为变更，用「你会看到什么」描述）** → **📦 更小更快** → **技术细节（可略过）**。（**「已知但本期未处理」一节已由用户 2026-10-01 取消**；上游 `nao-skill@0.11.0` 同此。）
    - **已知问题出口**：会影响用户 ⇒ 写入「**⚠️ 请留意**」；否则下沉「技术细节（可略过）」。
    - **行为变更必须写清用户视角的后果**（例：_点过之后按钮会变「已撤销」且不可再点_），不得只写内部机制。
    - **内部/开发者向信息**（版本号对照、依赖升级、守卫、门禁数字）保留在「技术细节」段，供审计用。
- **发版版本一致性校验（T776 / Issue #380）**：发版前后跑 **`pnpm run guard:release-versions vX.Y.Z [--assets <dir>]`**（root / `apps/web` / `apps/desktop` 的**顶层** `version`、tag、`latest*.yml` 须同一；exit `0` 全过 / `1` 不一致或缺失 / `2` 用法错误；⛔ 勿用 `grep '"version"'` 核对 —— 会抓到 `devEngines.packageManager.version`）。
- **依赖审计守卫（T789 / Issue #388 批次三的可执行防线）**：**发版前 / 批末 / 每次改 `pnpm-workspace.yaml` 的 `overrides` 前后**跑 **`pnpm run guard:audit`**（`0` 通过 / `1` critical > 0 或 advisory 总数 > 阈值 `12` / `2` 环境错误）；`overrides` 的 exact-key（如 `undici@6.28.0`）按「键区间 ∩ 依赖方**声明**范围」匹配，上游改声明范围时会**静默失配**（解析退回带漏洞版本，而 `install` / `check` / `test` / 七守卫**全部照绿**）⇒ 本守卫是唯一能发现该退化的门禁。细则见 `docs/reports/2026-11-23-dep-audit-batch1.md` §7.2。
- **主干同步纪律（2026-09-29 教训，跨仓通用）**：**开分支前必须先 `git fetch` 并核对本地主干是否落后于远端**（应为 `git log --oneline origin/main..HEAD` **空**；若刻意基于落后主干，须**明确声明**），否则 **squash 合并会把本地「未推送的提交」一并带入主干**。实测事故：`nue-ui` 仓本地 `master` 领先 `origin/master` **6 个提交**（含已发布产物所依赖的功能提交）⇒ 合并 PR 后 6 个提交一并落地（**经评估「结果正确、不作回退」**：其中 `bf37279` 正是已发布 `nue-ui@1.13.0` 的 `NueMessage extension` 来源，回退会造成「主干源码 ≠ 已发布产物」）。**规则**：① 开分支前 `git fetch` + 核 `origin/<主干>..HEAD` ② 跨仓作业**一律从 `origin/<主干>` 拉分支**（`git checkout -b <branch> origin/master`）③ 发现分叉**先报 PM，不擅自 `reset --hard`**（尤其工作区有他人未提交改动时）。
- **派单表述纪律（2026-09-29 教训）**：**同一份派单中不得同时出现「授权你合并 PR X」与「⛔ 不自行合并」** —— 实测因此产生歧义（worker 按前者合并了一个一行改动；改动与证据均正确，故未回退）。⇒ **授权必须逐 PR 明确**：写清**哪个 PR 可合**、**哪个禁止**，副本内不得自相矛盾。

### 项目红线

> **⚠️ 2026-09-23 修正（arch `T121` 发现，PM 核实）**：移动端门禁 pathspec 原写 `apps/mobileapp`，**该目录不存在**（实际是 **`apps/mobile`**）⇒ **`git status --porcelain -- apps/mobileapp` 被 git 静默忽略、门禁恒为 0**（**验收口径漏洞**）。已全部改为 **`apps/mobile`**。**核实结论：本批（近 40 提交）未触碰 `apps/mobile` / `packages/presentation-react`** ⇒ **红线未被违反**，但**门禁此前是空转**。`.agents/**`（舰队角色卡）内的同一路径亦须修 ⇒ **挂 nao-skills 下一批**。

- **移动端红线**：`packages/presentation-react` 与 `apps/mobile` 不随桌面端 / Web 需求改动，除非用户明确授权
- 服务端契约（如分页稳定排序）不得为展示层需求擅动
- **流程（2026-09-24 用户启用）：GitHub flow** —— 一个需求 = 一个 **Issue** + 一条分支 `feat/<issue-id>-<slug>` + 一个 **PR**（**squash 合并**，main 上 1 条 = 1 需求）；**`main` 为始终可发布的主干**；**合并由 RD 在 PR 上执行**，**PM 不亲自合并、不 `push` main**（PM 只验收授权 + 发布）；**tag 指向 main 的合并提交**；Issue 只放 TL;DR/AC/优先级/`docs/` 指针（**正文权威在 docs，禁双源**）；**文档与台账随任务 PR**（PRD 定稿 / 报告 / ADR / `tasks-state` / 索引 / release notes 与实现同属**一条** PR，**禁为文档单开 PR**、禁任务期文档独立直落 main；例外仅立项摘要三条件 —— BR1–BR6 见 `github-flow.md`「文档与台账载体」）；细则 `$NAO_SKILLS/.agents/skills/github-flow.md`，运行时状态见 `docs/tasks-state.md`「需求分支 / PR / 发布」。**唯一例外（须登记白名单）**：历史积压追平的 baseline 合并可用 **merge commit**（一次性），其后严格 squash；无 `gh`/无远端时按该技能「降级」表执行并在台账标注。

<!-- NAO FLEET END -->