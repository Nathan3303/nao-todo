# 产品交接 · NaoTodo

> 单一权威：`.nao-fleet/product.md`。事实可追溯至各条证据路径；无证据且未确认处写「待确认」。

## 一句话定位

- NaoTodo：面向个人用户的待办任务应用，功能简洁、体验流畅，覆盖任务管理、日历排期与番茄专注；Web + Electron 桌面双端，数据本地优先（IndexedDB）并与跨仓后端 `nao-todo-server`（Go）同步。（证据：GitHub 仓库描述、`README.md`、`AGENTS.md`、`FEATURES.md` §1）
- 产品形态：**C 端消费级应用，不是后台管理台**（证据：`AGENTS.md` 产品定位与界面原则）。

## 问题与目标用户

- 目标用户：个人用户（单机 + 个人账号），注重数据本地优先与操作流畅；非团队协作 / 企业管理场景（仓内无协作 / 权限 / 工作区 / 共享类能力，见 `FEATURES.md`）。
- 问题：个人日常的待办、日历排期与专注计时分散在多个工具；在线工具断网即不可用，需要一套本地优先、可跨端同步、简洁高效的解决方案。

## 目标与成功指标

- 目标：简洁流畅的个人待办任务管理体验 + 本地优先的数据可靠 + Web / 桌面一致。
- 成功指标（仓内无产品埋点，以可验证的体验与质量口径为准）：
    - 核心链路「创建 → 排期 → 提醒 → 完成」无阻断。
    - 同步不丢数据，冲突可解释并由用户显式选择以谁为准。
    - 大库列表首屏加载有界、按需分页读取。
    - 全范围门禁（`vp check` / 测试 / 双端构建）0 error。

## 范围与非目标

- 范围内：任务（一层子任务、检查项、评论、标签、清单、提醒、放弃、软删除与恢复、归档）、表格 / 列表 / 看板三视图与批量操作、日历月 / 周 / 日三视图、番茄钟、全局搜索、任务导出 Markdown、多语言、账号与鉴权、同步与冲突处理、桌面托盘 / 自启 / 应用内更新。
- 非目标：移动端（已下线，不得重现）；重复任务（仅有「提醒重复」、不生成任务实例）；关闭应用后的系统级 Web 提醒（无 PWA / Web Push）；多设备只提醒一次；团队协作 / 后台管理台形态。

## 产品约束与红线

- 界面文案说人话，⛔ 面向用户裸露内部术语 / 技术键名；C 端视觉化；信息分层（列表只承载名称级信息，技术细节进详情区）；状态三重冗余（颜色 + 符号 + 文字标签）。
- 对比度：文本 ≥4.5:1，图形 / 状态边框 ≥3:1；内容区 loading / error / empty 一律 `LoadingError`；沿用既有 `nue-*` token 与组件，⛔ 另创体系（`DESIGN.md`）。
- 移动端已下线（#434）：`apps/mobile` 与 `packages/presentation-react` 不得重现；Web 移动浏览器视口与安全区不变量仍生效（`DESIGN.md` §4）。
- 架构边界：依赖单向（应用层 → 领域层），业务规则只落领域层，共享内核极小化并受守卫门禁约束（`AGENTS.md` 架构边界与分层约束）。
- 交付流程：GitHub flow —— 1 需求 = 1 Issue + 1 分支 + 1 PR（squash 合并），文档随任务 PR 入库（`AGENTS.md` 项目红线）。

## 现状能力

- 当前版本 `v1.22.4`（`package.json`、`docs/releases/v1.22.4.md`）。
- 能力清单权威：`FEATURES.md`（盘点基线 v1.21.0，并由 `docs/releases/` 逐版增量）。
- 能力面：任务全生命周期 + 提醒（本机判定、免打扰时段、SSE / 本地定时扫描）、清单与标签、三视图、日历三视图、番茄钟、全局搜索、同步与冲突对比、桌面托盘与自动更新、i18n 中英。
- 后端联动仓：`~/Projects/nao-todo-server`（`../nao-todo-server`，Go / MIT）—— API、同步、鉴权、限流；本地栈 `docker compose up -d`（MySQL 8.4 + Redis + app）。
- 线上域名（用户 2026-12-28 确认）：站点 `todo.nathanao.space`，API `https://todobe.nathanao.space/api`（证据：`README.md`、`apps/web/.env.production`、`apps/desktop/src/renderer/csp-policy.ts`）。
- 移动端已于 2026-12-08 整体下线并删除目录（#434），客户端 = Web + 桌面；架构侧新增 `packages/domain-base`（`Entity` / `ViewObjectBase`），内核守卫 8 文件 / 244 行 / 19 导出（证据：`docs/tasks-state.md`、`AGENTS.md`）。

## 方向与优先级

- P0：数据安全与同步正确性。
- P1：体验与性能（大库列表 / 日历 / 搜索 / 提醒）。
- P2：架构与门禁维护（只减不增，不为纯清理单开批次）。
- P3：用户可见新功能（需用户立 Issue 定序）。
- 硬约束：移动端不回建（已下线）。
- 近期主线（证据：git log / `docs/tasks-state.md`）：DDD 架构收敛（#421）、边界守卫硬化（#423/#426/#428/#430/#432）、移动端下线（#434）、任务写入正确性（#419）、大库列表性能（#418/#420）；434/426 已合并收口（`ed74ff05`，2026-12-08），无活批次。
- 当前开放 Issue = 0（`gh issue list`，2026-12-28 复查）；下一批具体选题待用户定序。

## 待决问题

- 下一批选题优先级（继续质量 / 性能收敛，还是转向用户可见新功能）待用户定序。
- `FEATURES.md` 基线版本滞后（v1.21.0 vs `package.json` v1.22.4）是否安排更新。
- 产品级量化指标（留存 / 活跃 / 使用时长）暂缺，若引入埋点再定。
- `DEF-167`（39 条 warning）到期 2026-12-31，需三选一（清零 / 续期 / 接受）（证据：`docs/tasks-state.md`）。

## 事实源与指针

- `AGENTS.md`：项目属性、工程红线与架构 / 界面约束。
- `README.md`：对外定位、技术栈、运行与构建方式。
- `DESIGN.md`：项目级界面约束契约与验收阈值。
- `FEATURES.md`：当前能力事实清单（含 `docs/reports/2026-11-23-features-reaudit.md`）。
- `docs/prds/`、`docs/adr/`、`docs/designs/`：需求规格与架构决策。
- `docs/releases/`、`docs/tasks-state.md`、`docs/tasks-archive.md`：版本与批次事实。
- 联动后端仓：`~/Projects/nao-todo-server`（`../nao-todo-server`，GitHub 描述「NaoTodo 待办任务平台的服务端仓库。」，Go / MIT，默认分支 `main`）；联动仓记录文件 `.nao-fleet/collaborations.yaml`（code `server`）。
- GitHub 仓库信息：`gh repo view Nathan3303/nao-todo`（描述、homepage、MIT）。
- `.nao-fleet/task-idx.md`（当前为空）· `.nao-fleet/tasks/`（空）。

## 变更记录

- 2026-12-27 · 首次创建 · 确认人：用户
- 2026-12-28 · 核实事实并补移动端下线 / 架构现状 / DEF-167 待决 · 确认人：用户
- 2026-12-28 · 域名定论（站点 todo.nathanao.space / API todobe.nathanao.space）并修正 README · 确认人：用户