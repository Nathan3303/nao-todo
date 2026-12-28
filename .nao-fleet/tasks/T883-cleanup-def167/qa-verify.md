# QA 独立验收报告 · T883（清账批：DEF-167 清零 + 文档台账）

- 状态：已定稿 · 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T883-cleanup-def167/kickoff.md`「任务范围」1–6 · Issue #436
- 被测：分支 `chore/436-cleanup-def167` · 提交 `3d1ac4af`
- 派单范围：独立验收 T883 全量门禁 + DEF-167 真修证明 + 文档清账核对 + 提交卫生；未做：范围外顺手项
- 派单作用域与变异：AC 作用域 = 全仓 `vp check`；变异 1 组（见下）命中

## 门禁结果

- 门禁结果：check=0 · docs-build=na · repro=na · regression-test=0

## 测试计划

- 测什么：全仓格式/lint/类型（`vp check`）· 全仓单测/集成 · 7 项守卫 · 双端构建 + 产物注释守卫 · 移动端下线断言 · DEF-167 警告 39→0 与变异复现 · 文档清账 5 项 · 提交卫生。
- 不测什么：业务行为/E2E/UI 视觉（chore 无行为变更、无界面改动）；`docs/reports/defect-pool.md` DEF-167 正文（范围外）。
- 风险评估：低。最高风险为「靠配置/豁免压警告」⇒ 以 diff 配置面 0 变更 + 禁用指令 0 新增 + 变异复现三重排除。

## 分层对齐

- 本批为 lint 真修 + 文档台账，无非业务分层新增；回归以全仓测试覆盖 domain/application/infrastructure/presentation。
- 各态断言：不适用（无新脚本/无跨脚本数据通道）。

## 数据通道

- 不适用：无跨脚本数据传递；所有数字以命令输出为准。

## ① 跑了什么命令（逐字）

```bash
pnpm exec vp check
pnpm exec vp test --run
for g in guard:ddd guard:gate-pathspec guard:barrel-imports guard:test-location guard:layer-boundaries guard:kernel guard:commit-scope; do pnpm run $g; done
test ! -d apps/mobile && test ! -d packages/presentation-react
pnpm exec vp run webapp build
pnpm run desktop:build
git diff origin/main...HEAD --name-only | grep -E '(vite\.config|oxlint|eslint|package\.json|tsconfig|\.oxlint)'
git diff origin/main...HEAD -U0 -- . ':!*.md' | grep -E '^\+.*(eslint-disable|oxlint-disable|@ts-ignore|@ts-expect-error)'
# 变异：git show origin/main:apps/web/src/hooks/use-auto-change-theme.ts > 同路径 → vp check 该文件 → 还原
gh pr view 440 --json body -q .body
grep -nE '待验收|T882.*进行中' docs/tasks-state.md ; grep -n 'DEF-167' docs/tasks-state.md
grep -n '^## 4\.' DESIGN.md ; head -12 FEATURES.md ; git status --porcelain
```

## ② 实测数字

- `vp check`：rc=0 · **0 error / 0 warning · 1638 files**；fmt `All 2080 files are correctly formatted`
- 全仓 `vp test --run`：rc=0 · **506 文件（505 passed + 1 skipped）/ 4185 passed（6 skipped）/ 0 红**
- 守卫：`guard:ddd` rc=0 · `guard:gate-pathspec` rc=0 · `guard:barrel-imports` rc=0（1638 文件 / 1846 导入 / 2591 命名）· `guard:test-location` rc=0（506 文件）· `guard:layer-boundaries` rc=0（legacy 0→0；assembly 7 条 / 命中 12；domainSharedDeep 5/5）· `guard:kernel` rc=0（8 文件 / 244 行 / 19 导出）· `guard:commit-scope` rc=0
- 移动端下线断言：rc=0（`apps/mobile` 与 `packages/presentation-react` 均不存在）
- `webapp build`：rc=0 · `desktop:build`：rc=0（`guard:dist-comments` 扫描 117 产物 / 注释 9 条 / 无违规）
- DEF-167 真修：diff 47 文件；配置面变更 **0**（`CFG_CNT=0`）；`eslint-disable`/`oxlint-disable`/`@ts-ignore`/`@ts-expect-error` 新增 **0**（`DIR_CNT=0`）；PR 此前实测修复前 39 warning → 现 0 warning
- 变异自证：改回 `use-auto-change-theme.ts` 基线版 ⇒ `vp check` 该文件 **1 warning** `react(immutability)`（Found 0 errors and 1 warning in 1 file）；还原后 `git status --porcelain` 空
- 提交卫生：分支 3 提交（`74068984 docs` · `f1c15775 fix` · `3d1ac4af docs`）无 wip 前缀；工作区 clean；PR #440 正文含 `Closes #436`

## 缺陷（闭环）

- 无。

## ③ 逐 AC 结论

- **范围 1/真修**：PASS —— 0 error / 0 warning / 1638 files；配置面与豁免 0 新增；变异复现 1 warning。
- **范围 2/待提交文档入库**：PASS —— diff 含 `.gitignore` `AGENTS.md` `README.md`（域名 `todo.nathanao.space`）`docs/tasks-state.md` `docs/tasks-archive.md`；`.nao-fleet/` HEAD 17 文件（含 `product.md`）。
- **范围 3/`.nao-fleet/` 格式**：PASS —— `vp check` 全绿含 `.nao-fleet/`。
- **范围 4/tasks-state 矛盾行**：PASS —— `待验收|T882.*进行中` 命中 **0**；开放 Issue 清单「无」；`DEF-167` 已清注记（39/64 历史口径，当前 0）。
- **范围 5/DESIGN §4 标题**：PASS —— `## 4. Web 移动浏览器视口与安全区不变量`。
- **范围 6/FEATURES 头**：PASS —— `> **对应版本**：v1.22.4 · main = 11de420c（2026-12-03）`。

## ④ 未覆盖项与理由

- UI 视觉走查：不适用（无界面变更）。
- `docs/reports/defect-pool.md` DEF-167 历史条目正文：范围外（RD 已在 PR 列入未做，由 PM 定）。
- 备注：开工卡记 `.nao-fleet/` 6 文件经 `--fix`、PR 记 13 文件，计数口径有差；实测 17 文件全部格式通过，不影响结论。

## 结论（放行 / 不放行）

放行。全仓 `vp check` 0 error / 0 warning（1638 files）、全仓测试 506 文件 / 4185 例 / 0 红、7 守卫与双端构建全 rc=0，DEF-167 真修经 diff 与变异双证；无已知残留阻断项。