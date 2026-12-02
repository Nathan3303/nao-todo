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

## 工程规范（校验 / 门禁 / 提交 / 发版）

- **运行时文档地图**：运行时任务状态 `docs/tasks-state.md`｜需求与决策留痕 `docs/prds/`、`docs/adr/`｜缺陷单一登记源 `docs/reports/defect-pool.md`。
- **待整理事项**：`docs/reports/defect-pool.md` 是缺陷唯一权威登记源，发现即登记，再决定是否立单。

### 校验与构建

- `vp install` → `vp check`（格式 + lint + 类型）→ `vp test`。
- 守卫：`pnpm run guard:ddd`（领域隔离 + **domain 禁引 `@nao-todo/shared/components`**）· `pnpm run guard:mobile-imports`（**移动端红线**：`packages/presentation-react` / `apps/mobile` 禁引 `persistence-local` / `persistence-sync`，会拖入 Dexie）· `pnpm run guard:barrel-imports`（**导入面可解析性**，覆盖 `.vue` 的 type-only 导入，补 `vp check` 的 `TS2305` 盲区；纯静态 0.6s）· `pnpm run guard:gate-pathspec`（**门禁 pathspec 存在性**，防「路径写错 ⇒ git 静默忽略 ⇒ 门禁恒 0」；文档确需引用错误路径示例时该行加 `<!-- gate-pathspec:ignore -->`）· `pnpm run guard:test-location`（测试文件须在 `__tests__/` 内，排除移动端两处与构建产物）· `pnpm run guard:commit-scope`（提交前预检）· `pnpm run guard:audit`（依赖审计）· `pnpm run guard:release-versions`（发版版本一致性）。
- 构建：`pnpm exec vp run webapp build`、`pnpm run desktop:build`。⚠️ **`desktop:build` 只产出 `apps/desktop/out/`（electron-vite build），可运行的本地包需再跑 `apps/desktop/node_modules/.bin/electron-builder --dir`**（= `dist:dir` 去掉 icon 步）—— 2026-10-27 两次把「编译通过」误当「可运行产物已更新」。`desktop:build` 现为「构建 + 产物注释守卫」两段，rc=0 不等于「仅仅编译通过」。
- **对照 / 回归类构建一律在 `git worktree` 固定提交里做**（`git worktree add /tmp/x <commit>`，测完 remove），避免把在制改动打进包。

**全范围门禁（交付验收口径）**：① `pnpm exec vp check`（格式 + lint + 类型，**0 error**）；② **全仓** `pnpm exec vp test --run`（非子目录；须报**文件数 / 例数 / 红数**）；③ `pnpm run guard:ddd`（exit 0）；④ `webapp build` 与 `desktop:build`（均 exit 0）；⑤ 移动端红线 `git status --porcelain -- packages/presentation-react apps/mobile` = **0 行**；⑥ `guard:gate-pathspec`；⑦ `guard:barrel-imports`；⑧ `guard:mobile-imports`；⑨ `guard:test-location`（⑥–⑧ 为用户 2026-09-23 确认保留项，⑨ 为 2026-09-29 新增，已接入 CI `check`）。

**门禁执行口径**：迭代期只跑**受影响面 + 其依赖包**并给**精确数字 / 退出码**（不得只写「pass」，只跑子目录而不说明面不算数）；全仓门禁在批末统一跑 1–2 次作为硬闸门。全仓转红 ⇒ 定位到谁的面谁返工。

### 测试提速纪律（实测结论，勿重复试错）

- **分级跑**：迭代期只跑受影响文件 / 子包（`pnpm exec vp test <paths>`），全仓 `vp test --run` 只在批末。**最快单文件验证 = `pnpm exec vp test --run <test 路径>`（实测 4.8s）**；改 src 用 `related --run <src>`（16.1s），但 ⚠️ **barrel 盲区**：仅经 `packages/*/index.ts` 间接可达的 src **返回 0 文件** ⇒ 必须 grep 兜底。
- **禁并发跑全仓**：同一时刻只允许一个全仓测试 / 门禁进程（并发会互相抢 CPU，实测全仓 **82s ↔ 156s** 抖动的主因）。
- **洁净前提**：跑全仓前确认 ① 工作区无他人未提交改动 ② 无并发测试进程（`pgrep -af vitest`）。同 worktree 并发跑共享 `.vite` / vitest 缓存并读到对方在制文件 ⇒ 出现过一次性假 flake（`t671 Z1`，随后单独全仓 ×2 + 定向 ×15 = 17/17 绿）⇒ **并发下的红不算红，也不得当作干净基线**。
- **根因与已证无效项**：套件是**聚合工作量**驱动（真跑测试仅占 3%，主成本是 `import`；内部包 barrel `export *` × `isolate:true` ⇒ 每文件重付 infrastructure 层 ≈2.6s）；jsdom 固定税 ≈0.82s/文件。**勿再试**：`--pool=threads`（+4%）· `--maxWorkers=4`（+10%）· 全仓 `--no-isolate`（−36% 但 37 红 / 9 文件泄漏）· `--changed` 追速度 · 拆分超大测试文件以降全仓 wall（T119 实测 +1%，但对受影响面迭代有效：关键路径 −58%）· 测试侧改深路径导入（T120a：真实收益 <0.3%，唯一杠杆在生产侧）。
- **对照类测量（提速 / 体积 / 任何 pre-post 比较）必须多次对照 + `git worktree` 固定提交**，单跑不可用（曾把冷缓存假象当成 −4.5s）。
- **判据优先级**：结构性硬指标（import 聚合 / 模块图 / 产物模块数）为准，wall 在噪声带内不可判。

### 提交纪律

- **精确 pathspec**，禁 `git add -A`；只提自己文件用 **`git commit --only <paths>`**，提交前必须 `git diff --cached --name-only` 核对 index 实际内容。
- **提交前必须 `git status --porcelain`**：若存在不属于本次 pathspec 的 tracked-but-unstaged 改动（`M` / `MM`）⇒ 先等其 owner 提交或将本批次改动整理完再提，**不得直接提交**。理由：pre-commit 钩子 `vp staged`（lint-staged）会按**整棵工作树** `git stash` → `vp check --fix` → 恢复，**不是按 pathspec** ⇒ 同刻未提交改动会被卷进循环且恢复阶段可能不回来（2026-11-11 实测丢了两个在制文件，仓内留 2 条 `lint-staged automatic backup` stash）。**⛔ 禁为规避该风险用 `--no-verify`**（等于把「可能丢改动」换成「本次失去格式 / lint 门禁」）。残留 `lint-staged automatic backup` ⇒ 上报，不自行 drop。
- **提交前自动预检**：`pnpm run guard:commit-scope`（`0` 无阻断 / `1` 有 tracked 未暂存改动会被整树 stash 卷走 / `2` 用法错误；`--allow <pathspec...>` / `--json`）—— 有阻断项时先等 owner 提交，或 `git stash push -m "<编号>: 暂存" -- <路径>`（恢复后 `pop`）。
- **临时探针 / 夹具**必须放**仓库外**（`/tmp/<name>/`）或跑完立刻删，⛔ 不得留在工作区（2026-11-13 一次 `.t717-render-probe/` 留在工作区 ⇒ 全仓 `vp check` rc=1 假红）。收尾前必查：`git status --porcelain` 只应剩本次要提交的文件。
- **pre-commit 钩子 `vp staged` 会执行 `vp check --fix`**：以 `markdown` 为语言标记的代码围栏，其内部列表会被按 `.editorconfig` 的 `indent_size = 4` 重排（曾静默改写 PRD 的冻结格式基准）。需原样保留缩进的示例用 `text` 作为围栏语言标记。

### 行尾（EOL）约定

- 本仓 `.gitattributes` = **`* -text` + `/AGENTS.md text eol=lf`**：① `-text` 关闭 git 自动行尾转换，**保持既有 CRLF 基线零改动**（docs / 代码多为 CRLF）② **`/AGENTS.md` 必须根限定** —— 裸 `AGENTS.md` 会同时匹配 `apps/mobile/AGENTS.md`（库内 CRLF）⇒ 归一会触碰移动端红线（本机 stat 缓存看不出，**fresh clone / CI 会报 `M apps/mobile/AGENTS.md`**）。⛔ 禁止改成 `* text=auto eol=lf`（会把上千文件一次性归一 ⇒ 基线变更级大 diff，须走明确流程 + 通知下游）。
- `vp check` **能拦也能修** EOL 不一致，但**管不到 git 传输层**（Windows `core.autocrlf=true` 时仍会隐形漂移）⇒ 两者互补。
- **改本文件行尾类规则后必须跑「模拟 Windows」验证**：`git -c core.autocrlf=true clone` ⇒ `git status` 干净 + 关键文件 CR 计数正确（根 `AGENTS.md` = 0、`apps/mobile/AGENTS.md` = 25、docs 仍 CRLF）+ 无实质改动往返提交后 `git diff` 为空。**不得只看本机 `git status`**。

### 代码结构检索

- 优先用 **CodeGraph**（`codegraph` CLI 在 PATH，索引在仓内 `.codegraph/`，**不入库**）：`query` / `context` / `node --file <f> --offset/--limit` / `callers` / `callees` / `impact` / `affected`。
- 索引维护 `codegraph status`（`Pending Changes` 不影响可用性，提交前 `codegraph sync`）。⚠️ 已建索引的仓内跑非会话 `pi` 动作（`pi list` / `pi install`）可能留孤儿 daemon ⇒ 用 `( cd /tmp && pi list )`，已泄漏用 `codegraph daemons` 手工停。
- **禁 `cat` 全文**永久有效：一律 `read --offset/--limit` 行段 + 全仓 grep 穷尽清点。影响面结论须标注口径（图谱不覆盖动态加载如 `import.meta.glob`）。

### 前端与测试判据纪律

- **`:deep()` 必须写在 `<style scoped>` 顶层** —— 写进嵌套块会被展开成「父选择器 + `[data-v]` 目标」而**静默失效**（不报错、样式不生效）。
- **断言「框架 / 公共组件是否透传标记、是否按预期分配尺寸、内部类名是否存在」必须用真实组件挂载 + 打印实测值** —— stub 只能证明自己写的模板（反例：`nue-dialog` 上的 `:class` 被 nue-ui 完全丢弃，前三轮窄屏 CSS 全是死代码）⇒ stub 结果与静态推断不算证据。
- **判据必须有观测量 + 边界值**：只用「0 条 / 不出现 / 不发生」这类行为等价断言，可能被上游另一道筛子兜住而变成「不可杀」假象 ⇒ 补可观测代价（调用次数、解密次数、删除条数、耗时）+ 边界值（分页 / 限幅必须用「恰好一页」这类临界夹具）。变异跑不出红时先怀疑判据缺维度。
- **几何 / 滚动类探针两条硬前提**：① CDP 新 target 必须先 `Page.bringToFront`（必要时 `Emulation.setDeviceMetricsOverride`），否则新页面无布局视口、`clientHeight` 全为 0，几何断言会静默得出假结论；② 判据不得硬编码 rem 换算后的 px，用 `getComputedStyle` 取值 + 断言性质 + 夹具必须保证溢出；先断言「窗口活着」（`clientHeight > 0`）再断言被测性质。

### 本地开发与走查

- **走查载体一律用本地**：`pnpm webapp dev` ⇒ `http://localhost:5173`，API 走本地后端 `http://localhost:3302/api`（`.env.development` 默认值，⛔ 不要覆盖成生产 API）；前置 = 本地栈已起（`nao-todo-server` 的 `docker compose up -d`）。
- **dev server 用脱离会话的后台进程**：`cd apps/web && setsid nohup pnpm dev --host 0.0.0.0 > /tmp/webdev.log 2>&1 < /dev/null &`。**必须绑 `0.0.0.0`**（默认只绑 `::1`，部分浏览器打不开 IPv6 回环）、**日志固定落 `/tmp/webdev.log`**、⛔ 不用终端复用窗口托管（窗口消失会连带丢日志）。
- **访问地址固定 `http://localhost:5173`**：后端 CORS 白名单只有 `localhost:5173|5174`，用 `127.0.0.1:5173` 页面能开但接口被拦（实测无 ACAO 头）。
- **10 秒排障**：`ss -ltn | grep 5173` → `tail -30 /tmp/webdev.log` → `pgrep -af 'pnpm dev'`。
- **分工口径**：本地 dev ↔ 本地后端（测试数据，可随便点）；Vercel 预览 ↔ 生产 API（只读观感复核）。⛔ 不用 Vercel 分支预览做走查（受 Vercel Authentication 保护，302 登录墙）。
- **验证分工**：可自动化、可复现、可给数字的部分（单元 / 集成 / 探针 / 变异 / 失败演练）写测试；**视觉 / UI / 真机走查由用户本人执行**（打包后桌面端观感、交互手感、Toast、多端一致性）⇒ 交接时给**可勾选的验证清单**，由用户勾选回报。

### 发版

- **发版说明写作规范**：每次发版的 Release 说明**必须包含面向用户的「本次更新」段并置于最前**（GitHub Release 正文与仓库 `docs/releases/vX.Y.Z.md` 顶部一致），措辞遵守本仓 C 端「**说人话**」原则：
    - ⛔ 面向用户正文**不得出现内部术语 / 编号**：`DEF-xx` / `Txxx` / 提交哈希 / `aria-disabled` / `dirty` / 文件名 / 测试例数 / 守卫名 —— 一律下沉末尾「技术细节（可略过）」段。
    - 建议结构：一句话概括 → **✨ 更好用了** → **🐛 修好了** → **⚠️ 请留意（用「你会看到什么」描述行为变更）** → **📦 更小更快** → **技术细节（可略过）**（「已知但本期未处理」一节已由用户 2026-10-01 取消）。
    - 已知问题出口：会影响用户 ⇒ 写进「⚠️ 请留意」；否则下沉技术细节。内部 / 开发者向信息（版本号对照、依赖升级、守卫、门禁数字）留在技术细节段供审计。
- **版本一致性校验**：发版前后跑 `pnpm run guard:release-versions vX.Y.Z [--assets <dir>]`（root / `apps/web` / `apps/desktop` 的**顶层** `version`、tag、`latest*.yml` 须同一；`0` 全过 / `1` 不一致或缺失 / `2` 用法错误；⛔ 勿用 `grep '"version"'` 核对 —— 会抓到 `devEngines.packageManager.version`）。tag 必须指向 **main 的合并提交**。
- **依赖审计守卫**：发版前 / 批末 / **每次改 `pnpm-workspace.yaml` 的 `overrides` 前后**跑 `pnpm run guard:audit`（`0` 通过 / `1` critical > 0 或 advisory 总数 > 阈值 `12` / `2` 环境错误）。`overrides` 的 exact-key（如 `undici@6.28.0`）按「键区间 ∩ 依赖方**声明**范围」匹配，上游改声明范围时会**静默失配**（退回带漏洞版本，而 `install` / `check` / `test` / 守卫全绿）⇒ 本守卫是唯一能发现该退化的门禁。细则见 `docs/reports/2026-11-23-dep-audit-batch1.md` §7.2。
- 版本号：SemVer（feat → MINOR / fix → PATCH / 破坏性 → MAJOR）。

### 主干同步

- **开分支前必须先 `git fetch` 并核对本地主干是否落后**（`git log --oneline origin/main..HEAD` 应为**空**；若刻意基于落后主干须明确声明），否则 **squash 合并会把本地未推送提交一并带入主干**。
- 跨仓作业一律从 `origin/<主干>` 拉分支（`git checkout -b <branch> origin/main`）；发现分叉**先上报，不擅自 `reset --hard`**。

## 项目红线

- **移动端红线**：`packages/presentation-react` 与 `apps/mobile` 不随桌面端 / Web 需求改动，除非用户明确授权。门禁 pathspec 必须写 **`apps/mobile`**（历史上一度写成不存在的 `apps/mobileapp` ⇒ `git status --porcelain -- <不存在路径>` 被 git 静默忽略、门禁恒 0，属验收口径漏洞；`guard:gate-pathspec` 即为此设）。
- **服务端契约**（如分页稳定排序）不得为展示层需求擅动。
- **流程：GitHub flow** —— 一个需求 = 一个 **Issue** + 一条分支 `feat/<issue-id>-<slug>` + 一个 **PR**（**squash 合并**，main 上 1 条 = 1 需求）；**`main` 为始终可发布的主干**；合并由实现方在 PR 上执行，tag 指向 main 的合并提交；Issue 只放 TL;DR / AC / 优先级 / `docs/` 指针（**正文权威在 docs，禁双源**）。
- **文档与台账随任务 PR**：PRD 定稿 / 报告 / ADR / `docs/tasks-state.md` / 索引 / release notes 与实现同属**一条** PR —— **禁为文档单开 PR**、禁任务期文档独立直落 main（例外仅立项摘要三条件）。**唯一例外**：历史积压追平的 baseline 合并可用一次 **merge commit**（须登记白名单），其后严格 squash。
- **`.pi/` 与 `.agents/` 下的工具层文件不入库**：`.pi/npm/`、`.pi/*`（含 `APPEND_SYSTEM.md`）、`.codegraph/**` 均在忽略面；这些是本机工具产物，⛔ 不得为过 fmt 而格式化工具包内资产。