# QA 独立验收报告 · T886（Web 端申请持久化存储 + 设置页三态文案）

- 状态：已定稿 · 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T886-web-storage-persist/prd.md`（AC1–AC9 · 文案口径变更记录）· `cases.md`（12 目标 + 8 回归）· `kickoff.md` · Issue #439
- 被测：分支 `feat/439-web-storage-persist` · 提交 `213b2d12`（实现）+ `7f35c2f6`（任务文档）· PR #443
- 派单范围：独立验收 T886 全量门禁 + 12 目标/8 回归 + 变异 + 测试完整性 + 范围/文档/卫生；范围外未做：顺手项未做
- 派单作用域与变异：作用域 = 全仓 `vp check` + storage 服务/设置页挂载/桌面 stub/静态契约；变异 2 组独立复跑：AC1（移除 initPromise 复用）红→绿、AC7（文案改含禁词）红→绿

## 门禁结果

- 门禁结果：check=0 · docs-build=na · repro=na · regression-test=0

## 测试计划

- 测什么：AC1 支持+授予 persist 恰 1 次+状态 granted · AC2 已 persisted=true ⇒ persist 0 次 · AC3 storage/persist 缺失降级 unsupported · AC4 persist=false 未授予+本会话不重试 · AC5 桌面端零调用+无 Web 文案 · AC6 estimate/persisted 缺失/抛错四态降级+挂起 checking 不阻塞 · AC7 文案禁词/内部词 · AC8 无新增控件/布局/AC17 未削弱 · AC9 nue-* 风格+locale 三处齐备。
- 不测什么：真实浏览器 persist 授权弹窗（jsdom mock API 覆盖行为；真机授权策略归浏览器）；视觉走查（纯文案无新控件）。
- 风险评估：低。最高风险为「模块级状态跨用例串扰 / 文案含禁词 / 桌面端误打包 Web 逻辑」⇒ 单例 reset + 独立变异 + 桌面构建产物检查排除。

## 分层对齐

- storage 服务（纯逻辑 + `isWeb`/`getStorage` 注入端口）→ 启动接线（`main.ts` `void initStoragePersistence()` 非 await）→ 设置页 `SettingsLocalDataNotice` 真挂载 → 桌面 stub 同名隔离 → 静态契约（locale/禁用词/启动/无控件）。
- 各态断言（PASS）：授予（persist 1 次→granted）、未授予（not-granted 不重试）、不支持（unsupported 不崩）、抛错（persist/persisted/estimate throw→unsupported）、缺失（storage/三 API 任一缺→unsupported）、挂起（checking 不阻塞首屏/设置页）、桌面端（applies=false 零调用无 Web 文案）——各态不崩不阻塞且可见，不静默。
- 数据通道：不适用（纯前端 + 浏览器 API；数字以命令输出为准）。

## ① 跑了什么命令（逐字）

```bash
pnpm exec vp check
pnpm exec vp test --run
for g in guard:ddd guard:gate-pathspec guard:barrel-imports guard:test-location guard:layer-boundaries guard:kernel guard:commit-scope; do pnpm run $g; done
test ! -d apps/mobile && test ! -d packages/presentation-react
pnpm exec vp run webapp build
pnpm run desktop:build
pnpm exec vp test --run <5 个 t886-* 新测试文件>
# 独立变异 M1：use-storage-persistence.ts 删 `if (initPromise) return initPromise` → 跑 t886-storage-persistence → 还原
# 独立变异 M2：zh-CN granted 文案改含「受保护且永久保存，永不丢失」→ 跑 t886-contracts/retention → 还原
grep -rl 'navigator\.storage' apps/desktop/out/renderer | wc -l
grep -rnE '受保护|加密|永久保存|永不丢失|保证不丢|绝对安全|IndexedDB|navigator\.storage|\bpersisted\b|\bpersist\b|\bestimate\b' settings notice + storageRetention locale keys
gh pr view 443 --json body -q .body
```

## ② 实测数字

- `vp check`：rc=0 · **0 error / 0 warning · 1660 files**；fmt **2113 files** 全通过
- 全仓 `vp test --run`：rc=0 · **524 文件（523 passed + 1 skipped）/ 4267 passed（6 skipped）/ 0 红**
- T886 新测试：**5 文件 / 24 例 passed / 0 红**（迁移说明：完整对账 `git diff --diff-filter=A` 为 **5 个** `t886-*` 测试文件，非回执所述 6 个；新增文件清单见下）
- 守卫：`guard:ddd` rc=0 · `guard:gate-pathspec` rc=0 · `guard:barrel-imports` rc=0（1660 文件 / 1880 导入 / 2633 命名）· `guard:test-location` rc=0（524 文件）· `guard:layer-boundaries` rc=0（legacy 0→0；assembly 7/12；domainSharedDeep 5/5）· `guard:kernel` rc=0（8 文件 / 244 行 / 19 导出）· `guard:commit-scope` rc=0
- 移动端下线断言 rc=0 · `webapp build` rc=0 · `desktop:build` rc=0（`guard:dist-comments` 117 产物 / 9 注释 / 无违规）
- 独立变异 M1（AC1）：移除 initPromise 复用 ⇒ `t886-storage-persistence` **4 failed / 6 passed**（persisted 期望 2 次实得 4 次、persist 未授予 1 次实得 3 次、throw 1 次实得 2 次、Promise 复用人等）；还原后 **10 passed / 0 红**
- 独立变异 M2（AC7）：zh granted 文案改回含「受保护且永久保存，永不丢失」⇒ `t886-contracts` + `t886-storage-retention` **2 failed / 10 passed**（命中 /永久保存/ 与「永久保存」）；还原后 **12 passed / 0 红**
- AC5 桌面隔离取证：`apps/desktop/electron.vite.config.ts` 第 60–62 行 `@/hooks` 前缀优先指向 `src/renderer/src/hooks`（先于 `@`）；桌面 `main.ts` 零改动；桌面 stub `applies:false`/`init` no-op 零调用；桌面构建产物 `apps/desktop/out/renderer` 中 `navigator.storage` 命中 **0** 文件，隔离正当且桌面既有行为回归全绿
- AC7/8/9 取证：zh/en 新增 4 键三处（types/zh/en）齐备；新增文案禁词/内部词 grep 0 命中；notice 无 button/input/select/新容器，无新增 `--nue-*` token 定义；既有 `local-data-notice.test.ts`（AC17）**未改**（`git diff --name-only` 无命中）
- 测试完整性：新增 5 个 `t886-*` 测试文件（hooks 服务、notice 三态、notice 桌面隔离、desktop stub、静态契约）；**既有测试文件改动 0 个、删除既有断言 0**；全仓 524 文件回归绿
- 范围边界：diff 未触 `packages/kernel|domain-*`、无数据结构/存储键/IndexedDB schema 改动、无加密/备份/PWA、未新增控件/布局/token；PR #443 正文含 `Closes #439`；分支 2 提交（`7f35c2f6` docs + `213b2d12` wip，可读，squash 消 wip）+ QA 报告提交；工作区干净

## 缺陷（闭环）

- 无阻断缺陷。备注：回执/PR 所述「新增 6 测试文件」与实际 diff 不符——实际新增 **5** 个 `t886-*` 测试文件（见上列清单），仅计数口径差异，不影响覆盖与门禁。

## ③ 逐 AC 结论

- **AC1 PASS**：支持且授予：`estimate`→`persisted()=false`→`persist()`→再读 `persisted()=true` ⇒ granted；`persist` 恰 1 次；Web `main.ts` 挂载后 `void initStoragePersistence()` 非 await；变异 M1 红→绿。
- **AC2 PASS**：`persisted()` 首读 true ⇒ `persist` 0 次；重复 init 仍 0 次；设置页显示 granted 文案。
- **AC3 PASS**：`navigator.storage` 缺失、storage 缺 persist/persisted/estimate 四组 ⇒ 均 unsupported 不抛错不阻断，设置页显示不支持文案。
- **AC4 PASS**：`persist()` false ⇒ not-granted、重复 init persist 仍只 1 次、无 unhandledrejection；设置页显示未获持久存储+可能被清除。
- **AC5 PASS**：桌面 stub `applies=false`、零 Web API 调用；设置页不渲染 `[data-storage-retention-status]` 且无 4 个 Web 文案；桌面构建产物无 `navigator.storage`。
- **AC6 PASS**：persist 同步 throw/Promise reject → unsupported；persisted/estimate 缺失或 throw → unsupported；永不 resolve → 状态 checking、设置页正常挂载、`init()` 复用同一 Promise 不阻塞。
- **AC7 PASS**：三态措辞「已获持久存储 / 未获持久存储 / 不支持」；中英新增文案无「受保护/加密/永久保存/永不丢失/保证不丢/绝对安全」与 `IndexedDB/persisted/persist/navigator.storage/estimate/permanent/never lose/guaranteed/absolute/encrypt/protect`；变异 M2 红→绿。
- **AC8 PASS**：notice 仅新增 1 条纯文本 `<li>`；无 button/input/select/新容器；无新增 token；既有 AC17 测试文件 0 改动且全绿。
- **AC9 PASS**：沿用既有 `nue-*` 组件/token（`nue-div`/`nue-text`/现有列表样式），locale 4 键在 types/zh/en 三处齐备；按 PRD 不要求 `design.md`（无该文件符合预期）。

## ④ 未覆盖项与理由

- 真实浏览器 `navigator.storage.persist` 授权弹窗与真实清理策略：jsdom 仅能 mock API，行为断言已覆盖调用/返回/异常/挂起各分支；浏览器策略差异归真机/浏览器能力。
- 视觉走查：无新增控件/布局，仅文本条目；按 PRD 不产 design.md，已做 DOM 结构与文案契约静态核对（可选用户人工看设置页文案）。

## 结论（放行 / 不放行）

放行。全仓 `vp check` 0 error/0 warning（1660 files）、全仓 524 文件/4267 例/0 红、7 守卫与双端构建全 rc=0，12 目标 + 回归/两组变异/桌面隔离/文档与范围核对全过；无已知残留阻断项。