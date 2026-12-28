# QA 独立验收报告 · T884（搜索增强二阶 · T770 增量）

- 状态：已定稿 · 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T884-search-enhance/prd.md` §七 AC1–AC13 · `kickoff.md` · `cases.md`（19 目标 + 11 回归）
- 被测：分支 `feat/437-search-enhance` · 提交 `cf70a11d`（实现）+ `7ed2985c`（任务文档）· PR #441
- 派单范围：独立验收 T884 全量门禁 + 19 目标/11 回归 + 性能/DOM + 测试完整性 + 文档/卫生；范围外未做：`docs/reports/defect-pool.md` 历史条目未改
- 派单作用域与变异：全仓 `vp check` + 搜索三层（纯函数/引擎/entry 挂载）+ 静态契约；变异 2 组独立复跑均红→还原绿（见下）

## 门禁结果

- 门禁结果：check=0 · docs-build=na · repro=na · regression-test=0

## 测试计划

- 测什么：AC1 >5000 连续展开 · AC2 计数/空态 · AC3 createdAt（含 URL/常用搜索/白名单）· AC4 两态（拍板 B）· AC5 空词引导 · AC6 49/50/51 边界 · AC7 已全部加载 · AC8 >5 万截断提示 · AC9 DOM 策略/10k 行/性能 · AC10 条件变化回第一页 + 既有全回归 · AC11 旧 5000 路径双证 · AC12 设计一致性 · AC13 FEATURES 追平。
- 不测什么：服务端/kernel 契约（非范围未改）；浏览器视觉走查交用户人工验收清单；`docs/reports/defect-pool.md` 历史正文（范围外）。风险：低（靠旧常量残留/弱化断言过关 ⇒ grep + 行为 + 变异 + 既有用例逐处核对排除）。

## 分层对齐

- 纯函数（`search-tasks`/`search-sort`/`search-query`）→ 引擎 hook `use-search`（fake `list`）→ `entry.vue` 真挂载（真 tasksStore）→ 源码/文案静态契约；数据通道：不适用（纯前端）。
- 各态断言（PASS）：首拉失败错误态、刷新失败保留旧结果+可见提示/重试、空结果「共 0 条」+LoadingError、>5 万触顶提示、M=N「已全部加载」、条件变化重置、10000+ DOM 预算——均可见、不静默、不崩。

## ① 跑了什么命令（逐字）

```bash
pnpm exec vp check
pnpm exec vp test --run
for g in guard:ddd guard:gate-pathspec guard:barrel-imports guard:test-location guard:layer-boundaries guard:kernel guard:commit-scope; do pnpm run $g; done
test ! -d apps/mobile && test ! -d packages/presentation-react
pnpm exec vp run webapp build
pnpm run desktop:build
pnpm exec vp test --run <7 个 t884-*.test.ts + 5 个被改 t770/aside 用例>   # 12 文件 69 例
pnpm exec vp test --run --reporter=verbose apps/web/src/components/search/__tests__/t884-search-enhance.test.ts apps/web/src/views/index/search/__tests__/t884-entry-long-list.test.ts
# 独立变异 1：use-search.ts 临时加回 5000 展示截断（limit/hasMore/showMore）→ 跑 T884-01 → git checkout 还原
# 独立变异 2：search-sort.ts createdAt 默认 desc→asc → 跑 T884-03 → git checkout 还原
grep -rnE 'MAX_DISPLAY_ROWS|reachedDisplayCap|tooManyResults|search-more__cap|foundCount' apps/web/src/components/search apps/web/src/views/index/search packages/shared/locales
git diff --name-only origin/main...HEAD | grep -E '^(packages/(kernel|infrastructure|domain-[^/]+))/'
gh pr view 441 --json body -q .body
```

## ② 实测数字

- `vp check`：rc=0 · **0 error / 0 warning · 1645 files**；fmt 全通过（提交后 2092 files）
- 全仓 `vp test --run`：rc=0 · **513 文件（512 passed + 1 skipped）/ 4219 passed（6 skipped）/ 0 红**
- 目标面定向：12 文件 / 69 例 / 0 红（7 个新 `t884-*` 文件 + 5 个改动既有文件）
- 守卫：`guard:ddd` rc=0 · `guard:gate-pathspec` rc=0 · `guard:barrel-imports` rc=0（1645 文件 / 1862 导入 / 2609 命名）· `guard:test-location` rc=0（513 文件）· `guard:layer-boundaries` rc=0（legacy 0→0；assembly 7/12；domainSharedDeep 5/5）· `guard:kernel` rc=0（8 文件 / 244 行 / 19 导出）· `guard:commit-scope` 最终 rc=0（提交后复核；过程中生成本报告与 uiux `design.md` 未提交时曾阻断，已同提交入库）
- 移动端下线断言 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0（`guard:dist-comments` 117 产物 / 9 注释 / 无违规）
- 性能：5 万条过滤+计数+排序中位数 **relevance 17.87ms / createdAt 13.84ms**（均为 5 次中位数，≤50ms）；首屏 `list` 1 次、>5 万 1 大页+1 探测、`showMore` 前后调用数不变（零 I/O）
- AC9：10000 行初始挂载 **457.4ms** / DOM **500 行**；阈值 500/501 类切换正确；滚动触底追加至 1000 行；点击/Enter/tabindex=0 交互通过；`content-visibility:auto` + 挂载预算 500
- 独立变异：M1（恢复 5000 截断）→ T884-01 红（expected length 5050, got 5000），还原后 14/14 绿；M2（createdAt 默认方向 desc→asc）→ T884-03 红（expected order desc, got asc），还原后 14/14 绿
- AC11 源码 grep：旧常量/类/文案仅在 `t884-contracts.test.ts` 断言文本中出现，产品源码命中 0；`MAX_SCAN=50000` 保留
- 范围边界：diff 触 `packages/shared/locales`（i18n 键），未触 `packages/kernel|infrastructure|domain-*`、未改服务端契约、无新增 `--nue-*` token；PR #441 正文含 `Closes #437`；分支 2 提交（`7ed2985c` docs / `cf70a11d` wip，可读，合并 squash）+ QA 文档提交；工作区干净

## 缺陷（闭环）

- 无阻断缺陷。备注：① `design.md` AC4 已由 uiux 同步拍板 B（本轮工作区修改，随 QA 报告同提交）；② `entry.vue` CSS 注释写「>200 行」而常量阈值为 500，仅注释滞后不影响行为（未改功能代码，记录不阻断）。

## ③ 逐 AC 结论

- **AC1 PASS**：5200 条引擎连续展开至 5050/5200 无重复无丢条；变异 M1 红→绿。
- **AC2 PASS**：120 条 50/120→100/120→120/120；零命中「共 0 条」+ LoadingError 空态无旧行。
- **AC3 PASS**：createdAt 降/升序、回第一页、空值末位/id 收敛；URL 往返与非法白名单；常用搜索保存/回读/应用；变异 M2 红→绿。
- **AC4 PASS（拍板 B）**：首拉失败错误态+重试且无旧结果；刷新失败保留旧行+可见「刷新失败」提示+重试，不静默不清空；重试成功清错。
- **AC5 PASS**：q="" 既有引导空态、无结果列表/加载动作。
- **AC6 PASS**：49 全展示无按钮；50 全展示无按钮；51 首屏 50+点一次追加 1 条无重复后按钮隐藏。
- **AC7 PASS**：10 条与展开到底均显示「已全部加载」且加载动作隐藏。
- **AC8 PASS**：50001 条 → page1 limit=50000 + page2 limit=1 探测，capped=true，提示「仅搜索前 5 万条」。
- **AC9 PASS**：阈值 500、10000 行挂载 500 行 457.4ms、滚动追加 1000、首末行点击/Enter/tabindex 可用、content-visibility 生效。
- **AC10 PASS**：五类条件变化均回第一页并重算；REG-01..11（五档排序/截止日+含无截止日/分页步长/四维/已归档/清空/保存最近快捷/旧 URL/aside/空态高亮/刷新失败留存）既有 513 文件全绿。
- **AC11 PASS**：grep 产品源码 0 残留 + 行为 T884-01 + 独立变异双证。
- **AC12 PASS**：`design.md` AC 逐条 PASS（AC4 已同步拍板 B）；六档文案中英齐备/说人话、aria-live、LoadingError、窄屏换行契约；视觉观感留用户走查。
- **AC13 PASS**：FEATURES §7/§18/§20 已追平（六档排序含创建时间、截止日筛选、不设 5000 展示上限、计数/已全部加载、5 万上限、长列表策略），全仓用户可见文档旧表述 grep 0 命中。

## ④ 未覆盖项与理由

- 视觉观感/真机滚动流畅度交用户人工走查（非阻断）；`docs/reports/defect-pool.md` 历史条目范围外归 PM。
- 既有测试改动核对（均合理口径适配、非弱化）：`t770-engine` 改为全展开+allLoaded；`t770-sort-due-ui` 六档菜单/新 i18n 键；`aside-toggle` mock 字段改名；`t770-entry-paging-real` 计数改已加载 M/共 N 并增末态断言（更强）；`t770-entry-paging` 替身字段+已全部加载断言。

## 结论（放行 / 不放行）

放行。全仓 `vp check` 0 error/0 warning（1645 files）、全仓 513 文件/4219 例/0 红、7 守卫与双端构建全 rc=0，19 目标 + 11 回归/性能/变异/文档核对全过；无已知残留阻断项。