# QA 独立验收报告 · T885（任务级归档增量 · T768 增量）

- 状态：已定稿 · 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T885-task-archive-entry/prd.md`（AC1–AC12）· `cases.md`（13 目标 + 11 回归）· `kickoff.md` · `arch-review.md` · `design.md` · `adr-task-archive-semantics.md`
- 被测：分支 `feat/438-task-archive-entry` · 提交 `9361cb25`（实现）+ `49959422`（任务文档）· PR #442
- 派单范围：独立验收 T885 全量门禁 + 13 目标/11 回归 + 变异 + 测试完整性 + 范围/文档/卫生；范围外未做：顺手项未做
- 派单作用域与变异：作用域 = 全仓 `vp check` + 归档领域/仓储同步队列/可见性查询/组件挂载/静态契约；变异 2 组独立复跑：AC1（去掉批内 emit 抑制）红→绿、AC6（写子任务 archivedAt）红→绿

## 门禁结果

- 门禁结果：check=0 · docs-build=na · repro=na · regression-test=0

## 测试计划

- 测什么：AC1 批量归档+1 次刷新 · AC2 部分失败/可读原因/重试失败集 · AC3 三重冗余+不裸露键名 · AC4 离线入队+同步失败反馈 · AC5 只读拒绝+unarchive 例外 · AC6 父归档不写子 archivedAt · AC7 混合幂等跳过 · AC8 取消清单归档恢复全部 · AC9 既有行为全回归 · AC10 回收集箱+归档≠删除≠放弃 · AC11 设计契约/design.md · AC12 FEATURES§2/§4/§18+ADR。
- 不测什么：浏览器视觉走查（交用户人工验收清单）；真实网络同步（既有 sync 机制静态契约 + 全仓 sync 用例回归）。
- 风险评估：低。最高风险为「批量逐条 emit / 写子任务归档位 / 弱化既有断言」⇒ 独立变异 + 新增测试无删改既有文件排除。

## 分层对齐

- domain/usecase（`TaskUseCase` 守卫）→ infrastructure（`LocalTaskRepoImpl` / 队列 fake-indexeddb）→ 可见性查询（repo list / search）→ presentation（面板/footer/详情/搜索行挂载）→ 静态契约（源码/locale/design/FEATURES/ADR）。
- 各态断言（PASS）：批量全成功（成功提示+清空+1 次刷新）、部分失败（「已归档 X 项，Y 项失败」+原因+重试）、离线入队（本地 archived+queue upsert）、同步失败（既有 `sync-status-bar` 可见 `sync.failed` 不静默）、只读拒绝（`ARCHIVED_READONLY` 零写入+可读提示）——均可见、不静默、不崩。
- 数据通道：不适用（纯前端；无跨脚本数据传递）。

## ① 跑了什么命令（逐字）

```bash
pnpm exec vp check
pnpm exec vp test --run
for g in guard:ddd guard:gate-pathspec guard:barrel-imports guard:test-location guard:layer-boundaries guard:kernel guard:commit-scope; do pnpm run $g; done
test ! -d apps/mobile && test ! -d packages/presentation-react
pnpm exec vp run webapp build
pnpm run desktop:build
pnpm exec vp test --run <6 个 t885-* 新测试文件>
# 独立变异 M1：handlers/task.ts 去掉 `archiveBatchDepth === 0` 抑制 → 跑 t885 面板/执行器用例 → 还原
# 独立变异 M2：task-repo-impl.ts 归档时写子任务 archivedAt → 跑 t885-archive-semantics → 还原
grep -nE '无独立归档入口|只能随清单归档|无批量归档|任务级独立归档入口' FEATURES.md README.md
gh pr view 442 --json body -q .body
```

## ② 实测数字

- `vp check`：rc=0 · **0 error / 0 warning · 1653 files**；fmt **2104 files** 全通过
- 全仓 `vp test --run`：rc=0 · **519 文件（518 passed + 1 skipped）/ 4243 passed（6 skipped）/ 0 红**
- T885 新测试 6 文件：**24 例 passed / 0 红**
- 守卫：`guard:ddd` rc=0 · `guard:gate-pathspec` rc=0 · `guard:barrel-imports` rc=0（1653 文件 / 1876 导入 / 2626 命名）· `guard:test-location` rc=0（519 文件）· `guard:layer-boundaries` rc=0（legacy 0→0；assembly 7/12；domainSharedDeep 5/5）· `guard:kernel` rc=0（8 文件 / 244 行 / 19 导出）· `guard:commit-scope` rc=0
- 移动端下线断言 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0（`guard:dist-comments` 117 产物 / 9 注释 / 无违规）
- 独立变异 M1（AC1）：去掉批内 emit 抑制 ⇒ 2 文件 **6 failed / 3 passed**（emit 1 次期望实得 4 次、部分失败 3 次、混合 3 次）；还原后 t885-batch-archive-executor **4 passed / 0 红**
- 独立变异 M2（AC6）：归档误写子任务 `archivedAt` ⇒ `t885-archive-semantics` **1 failed / 3 passed**（expected '' got '2026-12-28T15:12:51.121Z'）；还原后 **4 passed / 0 红**
- 测试完整性：新增 6 个 `t885-*` 测试文件；**既有测试文件改动 0 个（`git diff --name-status origin/main...HEAD` 仅 A 新增，无 M 既有测试）**，无删除既有断言；受影响既有回归全绿
- AC3 取证：搜索行 `data-archived=true` + `TaskArchivedBadge`（`nue-icon archive 12px` 图标 + 文案「已归档」+ `--nue-primary-color-600/700/200` 中性弱化色 + `grayscale(1)`）；详情同组件复用；页面文本不含 `archivedAt`
- AC11 取证：`design.md` AC1–AC12 逐条 PASS/不在设计面；源码含 `role="alert"`、`aria-live="polite"`、`aria-label`（含失败数）、`max(100%, 40px)` 命中盒、`@media (max-width: 445px)` / `@media (min-width: 1200px)`、`max-height: 120px` 内滚
- AC12 取证：`FEATURES.md` §2/§4/§18/§20 追平，旧表述 grep **0 命中**；`adr-task-archive-semantics.md` 5 个必需节齐（背景/决策/理由/对照过的备选模式/参考来源）、三条决议在、≤60 行
- 范围边界：diff 未触 `packages/kernel|domain-*` 生产代码、未改服务端契约、无新增 `--nue-*` token、未在左侧栏加任务找回入口、无父→子数据级联（AC6 b）；PR #442 正文含 `Closes #438`；分支 2 提交（`49959422` docs + `9361cb25` wip，可读，squash 消 wip）+ QA 报告提交；工作区干净

## 缺陷（闭环）

- 无。

## ③ 逐 AC 结论

- **AC1 PASS**：轻确认取消不归档；确认后 3 项归档、成功提示+清空已选、`RefreshData` 恰好 **1 次**；变异 M1 红→绿。
- **AC2 PASS**：3 选中含 1 子任务被拒 ⇒「已归档 2 项，1 项失败」+ 可读原因「子任务不支持单独归档」（无错误码）+ 重试按钮；重试仅调用失败 id 一次，成功项不重复；全失败可见且按钮复位不卡死。
- **AC3 PASS**：搜索行与详情徽标图标+文案「已归档」+中性弱化色三重冗余；已归档/非归档行区分；文案不含 `archivedAt`。
- **AC4 PASS**：离线归档本地 `archivedAt/updatedAt` 立即生效 + tasks upsert 脏项入队；执行抛错/离线全部失败可见不阻塞；同步失败沿用 `sync-status-bar` `sync.failed` 可见反馈。
- **AC5 PASS**：`ARCHIVED_READONLY` 拦截 update/delete/restore/batchUpdate 且原方法零调用；仅 unarchive 放行并调用。
- **AC6 PASS**：父归档后父子默认列表均不可见；子任务 `archivedAt` 保持 `''`、无子任务队列脏项；取消父归档后恢复；变异 M2 红→绿。
- **AC7 PASS**：混合选中 1 已归档 + 2 未归档：仅调用未归档 2 个；已归档 `archivedAt`/`updatedAt` 不变；无失败区；成功提示+清空。
- **AC8 PASS**：清单归档→取消归档后活动任务与先前单独归档任务均恢复、他清单未被改、`deletedAt` 不动；与现状一致。
- **AC9 PASS**：REG-01..11 既有行为全绿（详情单任务入口/门控、搜索含已归档、清单级联、只读守卫、批量既有操作、删除/放弃/恢复、离线同步、徽标/i18n），全仓 519 文件无红。
- **AC10 PASS**：原清单仍归档取消归档 → `projectId='inbox'` + `archivedAt` 清空 + 提示；任务不入垃圾桶/不计已放弃；归档前后内容与删除/放弃位不变。
- **AC11 PASS**：`nue-*` 组件/token、无硬编码新 token、文案中英齐备说人话、LoadingError/内联失败区三态、窄屏 445/宽屏 1200 断点、命中区 ≥40×40、aria-live/role=alert/aria-label；`design.md` AC 逐条 PASS（视觉观感留用户走查）。
- **AC12 PASS**：FEATURES §2/§4/§18/§20 与实现一致，旧表述 grep 0；ADR 5 节齐、三条决议在（复用 archivedAt 零契约 / 不做父→子数据级联 / 取消清单归档恢复全部）。

## ④ 未覆盖项与理由

- 视觉观感/真机滚动与动画交用户人工走查（本仓不做无头浏览器自动化，非阻断）；真实网络断连同步失败以既有 sync 状态条源码契约 + 全仓 sync 用例回归覆盖（未起跨进程服务端）；既有测试改动 0 文件（新增 6 个 t885 文件覆盖 13 目标，无需逐处适配核对）。

## 结论（放行 / 不放行）

放行。全仓 `vp check` 0 error/0 warning（1653 files）、全仓 519 文件/4243 例/0 红、7 守卫与双端构建全 rc=0，13 目标 + 11 回归/两组变异/文档与范围核对全过；无已知残留阻断项。