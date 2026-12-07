# T856 · P3a 独立复验报告（QA）

- 结论：**PASS**（0 阻断缺陷；5 条观察项，均不改变放行结论）
- 验证对象：分支 `refactor/421-p3a` 顶端 **`5fd253c7`**（PR #427 draft）
- 提交面：C1 `ef72ef40` · C2 `b09e8fe0` · C3 `5fd253c7`；基线 `origin/main = 15bf65a6`
- 合同：`docs/reports/2026-12-04-p3a-sync-policy-spec.md` §一 / §2.4 / §4.2 / §4.3 / §五
- 角色边界：只监督与验证，**未改任何源码 / 测试 / 守卫**；变异均在临时改动后 `git checkout --` 还原，收尾工作区仅剩他人文档在制（见 §九）
- 执行环境：单进程串行（每轮前 `pgrep -af vitest` 为空），未与他人测试并发

---

## 一、结论摘要

| 项                    | 结论             | 关键实数                                                  |
| --------------------- | ---------------- | --------------------------------------------------------- |
| AC11 ①–⑤              | **PASS**         | ① 1 处 ② 定义 1 处 ③ 实质 0 违规（口径注） ④ false ⑤ true |
| `'none'` 收窄影响面   | **PASS（安全）** | 277 对矩阵：旧真→新假 68、旧假→新真 **0**                 |
| parity harness 可靠性 | **PASS**         | 快照与 `07a171d7` 语义差 **0**；矩阵 **802** 条           |
| 变异复核              | **PASS**         | **10/10** 全红（含 2 条自选）                             |
| 全范围门禁（11 项）   | **PASS**         | 全绿，双构建 rc=0                                         |
| §4.3 八条             | **PASS**         | 8/8 有独立判据                                            |
| C3-② 未做项           | **不做合理**     | `ViewObjectBase` 仍在 `shared/types`；守卫无该段          |

**放行判定：PASS。** 无「真冲突被判 applied / 本地修改丢失」风险；无新增越界；无移动端改动。

---

## 二、验证基线（本报告所有红/绿数字的对照面）

逐字命令：

```text
pnpm exec vp test --run <13 个定向文件>   → Test Files 13 passed (13) · Tests 136 passed (136) · 0 红
```

定向文件 = `t854-c1-wire-equality` · `t644-f09-pseudo-stale-equality` · `t675-field-types-remind-group` · `t675-ac5-matrix` · `t677-field-merge-core` · `t679-pull-merge-integration` · `t680-push-merge-integration` · `t682-conflict-fields` · `t855-field-merge-parity` · `policies-field-merge` · `policies-tombstone` · `values-equal` · `guard-kernel`。

---

## 三、AC11 ①–⑤ 逐条复算

命令与实测（自己跑，未采信 RD 回执）：

| #   | 判据                                                                    | 实测                                                                                                                                                                                                                                                                                                                         | 判定                                     |
| --- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| ①   | `grep -rn "const valuesEqual" packages apps` 恰好 1 处且在 kernel       | **1 处**：`packages/kernel/src/values-equal.ts:16`；`grep -rn "valuesEqual\s*=\|function valuesEqual"`（排除测试）亦仅此 1 处                                                                                                                                                                                                | PASS                                     |
| ②   | 空值集合定义 1 处                                                       | `isAbsentValue` 定义 **1 处**（`values-equal.ts:9`）；`isEmptySentinel` / `isEmptySyncSentinel` 定义 **0 处**（已删）；`sync-compare.ts:9` 仅为 re-export                                                                                                                                                                    | PASS                                     |
| ③   | `=== 'none'` / `toLowerCase() === 'none'` 只允许 remindRepeat wire 归一 | `toLowerCase() === 'none'` = **0**；`=== 'none'` = **4 处**：`sync-normalize.ts:44`（remindRepeat 字段级 wire 归一，仓内唯一生产归一）、`shared/reminder/next-occurrence.ts:62`（remindRepeat 语义：不重复 ⇒ 无下次）、`t644…test.ts:118`（测试夹具）、`t608-kanban-harness.ts:388`（CSS `display === 'none'`，grep 假阳性） | **实质 PASS，字面口径有差**（见观察 O5） |
| ④   | `name:'none'` × `name:''` 判不等                                        | 探针 `syncPayloadMatchesServer({name:'none'},{name:''})` ⇒ **false**（旧实现 true）；`'NONE'` ⇒ **false**                                                                                                                                                                                                                    | PASS                                     |
| ⑤   | `remindRepeat:'none'` × `''` 伪 stale 判等                              | 探针 ⇒ **true**；`× null` ⇒ **true**；`× 'daily'` ⇒ **false**（保真，未连带放宽）                                                                                                                                                                                                                                            | PASS                                     |

`valuesEqual` 边界探针（kernel 实测）：`null≡undefined≡''≡[]` 互等；`0×false` 不等；`0×null` 不等；`false×''` 不等；`'none'×''` 不等；`0`/`false`/`'none'` 的 `isAbsentValue` 均 false。

---

## 四、语义变更面（R1 核心）—— `'none'` 收窄是否产生新假冲突 / 真冲突被判 applied

**扫描面**：任务 `entityToPush` 全部 20 个字段 × 各字段可能取值（含 `null` / `''` / `'none'` / `'NONE'` / `[]` / `0`），共 **277 对** payload×server 组合，分别跑旧口径（重建 `isEmptySyncSentinel`：任意字符串 `'none'` 大小写不敏感当空）与新口径。

实测：

```text
matrix pairs = 277 | oldTrue -> newFalse = 68 | oldFalse -> newTrue = 0
```

- **旧假→新真 = 0** ⇒ 不存在「真冲突被判 applied」的可能。结构上也成立：新判等集合 ⊂ 旧判等集合（收窄只可能把「相等」变成「不等」，不会反向）。
- 旧真→新假 68 对，**全部**涉及字面业务值 `'none'` / `'NONE'`（任务名 / 描述 / 父任务 ID / 状态等）与 `''` / `null` 的对照；`remindRepeat` 因字段级归一一对也没变。
- **唯一合法哨兵 = `remindRepeat`**：`resToEntity` 仅该字段有 `|| 'none'` 兜底（`persistence-go/task/converters.ts:60`），`sync-normalize.ts` 也只对该字段归一。其余表的 `'none'` 命中均为无关语义（迁移动作 / CSS / 优先级枚举 on mobile）。
- 结论：**收窄后不会新增数据丢失**；新增的差异只出现在「用户确实把某个业务字段写成字面 `none`」这一病理场景，此时报冲突是**正确分类**（旧行为会静默丢本地写入）。
- 可观测判据：`syncPayloadMatchesServer` 逐对布尔 + `t644` 两条（伪 stale ⇒ applied / 真 stale ⇒ 落账）基线绿。

**风险提示（不判缺陷）**：`packages/presentation-react` 的优先级枚举含 `'none'`（移动端）。若服务端将来把它归一为 `''` / `null`，新口径会把原先被旧口径掩掉的情况暴露为冲突——方向仍是安全侧（保数据）。移动端红线未触碰。

---

## 五、parity harness 可靠性

### 5.1 快照真伪（与 `07a171d7` 逐字比对）

```text
git show 07a171d7:packages/infrastructure/src/persistence-sync/field-merge.ts  → 325 行
fixtures/legacy-field-merge.ts                                                 → 329 行
diff -u → 仅 2 个 hunk：① 顶部 +4 行冻结说明 ② import 3 行改路径
```

除 import 路径与该 4 行注释外**语义差异 0**（判定函数、分支顺序、特例、`lww` 退化逐字一致）。

### 5.2 矩阵覆盖（802 条分解）

| 类           | 条数    | 三态/边界覆盖                                                                    |
| ------------ | ------- | -------------------------------------------------------------------------------- |
| B1 标量      | 288     | 4 基准 × 6 远端 × 6 本地 × 2 winner（含 `null` / `''` / `0` / `false` / 键缺失） |
| B3 标签      | 200     | 4 × 5 × 5 × 2（含 `[]` / `null` / 双向删除 / 顺序差异）                          |
| B4 归档      | 200     | 4 × 5 × 5 × 2（显式 `null` / `''` / `undefined` 三态）                           |
| B2 提醒组    | 100     | 2 × 5 × 5 × 2（仅一侧改 / 各改不同字段 / 同值 / 基缺失）                         |
| 协议特例     | 10      | server-owned / `sortId=0` 两向 / 墓碑剔除 / 元数据剔除 / `fields` 缺省 / 混合    |
| `mode='lww'` | 4       | 两方向 × 有/无 base                                                              |
| **合计**     | **802** | 与回执一致                                                                       |

**缺项说明**：B5「墓碑谓词」不是合并字段，**不在 parity 矩阵**（矩阵仅有 `deletedAt` 剔除的 1 条间接用例）；其 `null` / `''` / `undefined` 三态由 `policies-tombstone.test.ts` 单测覆盖。另：快照文件 import 的是**新** `isAbsentStamp`，故 B5 谓词漂移对 parity **不可见**（M10 实测：谓词被改坏时 parity 仍绿、domain 单测红）——见观察 O2。

---

## 六、变异复核（10 个，改实现不改断言）

| #   | 变异点                                                  | 运行面                                   | 期望 | 实测                                                                                                                                         | 结论          |
| --- | ------------------------------------------------------- | ---------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| M1  | kernel `isAbsentValue` 重新把 `'none'` 当空（R1 回归）  | `values-equal` + `t854` + `t644`         | 红   | **3 failed / 7 passed**（2 文件红）                                                                                                          | 红 ✔          |
| M2  | kernel `valuesEqual` 把 `0` 当空                        | `values-equal`                           | 红   | **1 failed / 3 passed**                                                                                                                      | 红 ✔          |
| M3  | domain `resolveScalarField` 冲突 winner 方向反转        | `t855` + `policies-field-merge`          | 红   | **7 failed / 21 passed**（2 文件红）                                                                                                         | 红 ✔          |
| M4  | 适配器关闭提醒组处理（组字段退化为逐字段）              | `t855` + `t675` + `t682`                 | 红   | **2 failed / 8 passed**（`t682` + `t855` 红；**`t675` 未红**）                                                                               | 红 ✔（见 O1） |
| M5  | 删除 `sortId` 本地 0 ⇒ 取 R 特例                        | `t855` + `t677`                          | 红   | **1 failed / 39 passed**（`t855` 红）                                                                                                        | 红 ✔          |
| M6  | domain 纯函数 import `@nao-todo/infrastructure`（自选） | `guard:ddd` / `guard:layer-boundaries`   | 红   | `guard:ddd` rc=**0**（不在其判据面）；`guard:layer-boundaries` rc=**1**：「领域层禁引 …archive-conflict.ts:12 → '@nao-todo/infrastructure'」 | 红 ✔（见 O4） |
| M7  | 移除 pull 侧 `merged` 的 `undefined` 过滤（自选）       | `t679`                                   | 红   | **1 failed / 4 passed**，正是「`merged` 显式 undefined 守卫」用例：`expected undefined to be '2026-12-01T00:00:00.000Z'`                     | 红 ✔          |
| M8  | 标签并集移除「两侧删除集」（删除复活）                  | `t855` + `t677` + `t682`                 | 红   | **3 failed / 44 passed**（`t677` 2 条「删除不复活」+ `t855`）                                                                                | 红 ✔          |
| M9  | 移除 B4 归档优先分支                                    | `t855` + `t677` + `policies-field-merge` | 红   | **6 failed / 61 passed**（3 文件红）                                                                                                         | 红 ✔          |
| M10 | B5 `isAbsentStamp` 去掉 `''`                            | `policies-tombstone` + `t855`            | 红   | **2 failed / 2 passed**（domain 单测红；parity 仍绿）                                                                                        | 红 ✔          |

**作废并重跑的两次（诚实记录）**：

1. M5 首次用「整行删除」导致花括号失衡 ⇒ `Test Files 2 failed · no tests`（转换失败，不算断言红）⇒ 改为条件常量（`local[field] === 999999`）重跑，得上表数字。
2. M10 首次与 M9 并发执行 ⇒ 按项目纪律「并发下的红不算红」整轮作废；串行重跑得上表数字。

补充核对（R3 双实现面）：生产侧 `mergeBusinessFields` **定义 1 处**（`field-merge.ts:38`）+ **调用 2 处**（`sync-service.ts:890/1062`）；另有测试冻结快照定义 1 处（非生产）。`sameSyncValue` / `isEmptySyncSentinel` 生产侧残留 **0**。

---

## 七、批末全范围门禁（串行独占，11 项）

执行前确认：`pgrep -af vitest` 为空；工作区无我方改动。

| #   | 门禁                 | 命令                                                                    | 实测                                                                                                          | 判定 |
| --- | -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- |
| ①   | 格式 + lint + 类型   | `pnpm exec vp check`                                                    | **0 errors / 64 warnings / 1703 files**，rc=0                                                                 | PASS |
| ②   | 全仓测试             | `pnpm exec vp test --run`                                               | **Files 509 passed + 1 skipped (510)** · **Tests 4164 passed + 6 skipped (4170)** · **红 0** · rc=0 · 327.40s | PASS |
| ③   | 领域隔离             | `pnpm run guard:ddd`                                                    | rc=0                                                                                                          | PASS |
| ④   | 层边界               | `LAYER_BOUNDARIES_BASE_REF=origin/main pnpm run guard:layer-boundaries` | rc=0 · files **12** / assembly **12** / type **0** / runtime **0**                                            | PASS |
| ⑤   | 导入面可解析         | `pnpm run guard:barrel-imports`                                         | rc=0 · 1703 文件 / 1910 条导入 / 2708 命名                                                                    | PASS |
| ⑥   | 移动端导入红线       | `pnpm run guard:mobile-imports`                                         | rc=0 · 72 源文件 0 违规                                                                                       | PASS |
| ⑦   | 测试位置             | `pnpm run guard:test-location`                                          | rc=0 · 502 个测试文件                                                                                         | PASS |
| ⑧   | 门禁 pathspec 存在性 | `pnpm run guard:gate-pathspec`                                          | rc=0                                                                                                          | PASS |
| ⑨   | 内核上限             | `pnpm run guard:kernel`                                                 | **8 文件 / 236 行（≤250）/ 19 导出（≤20）**，rc=0                                                             | PASS |
| ⑩   | 移动端红线           | `git status --porcelain -- packages/presentation-react apps/mobile`     | **0 行**                                                                                                      | PASS |
| ⑪   | 双构建               | `pnpm exec vp run webapp build` / `pnpm run desktop:build`              | 均 **rc=0**（21.09s / 16.97s；`guard:dist-comments` 117 产物 OK）                                             | PASS |

导出数口径：以 `guard:kernel` 实测 **19** 为准；ADR 已追认 D1「18 为笔误」，**不按 18 判红**（与 PM 2026-12-07 指示一致）。

---

## 八、§4.3 八条抽验（不采信指针，逐条给作用域与判据）

| #   | 不能变                          | 独立判据（作用域）                                                                                                                                                | 验证                                                 |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1   | 同字段两端不同值 ⇒ 保留本地修改 | `t680:89` push-stale：`priority` 本地 `high` vs 远端 `low` ⇒ 落库仍 `high`、journal=`stale`、队列保留（push 链路）                                                | PASS                                                 |
| 2   | 两边改不同字段 ⇒ 0 冲突         | `t680:58`：本地改 `name`、远端改 `description` ⇒ `readJournal()` 长 0、两字段各自保留（push 链路）                                                                | PASS                                                 |
| 3   | 提醒四字段永不混搭              | `t675:43` 双方各改整组 ⇒ 整组 == 本地一侧；`t682:105` `conflictFields` 与 `loser` 均含**整组四字段**；`t855` 802 条逐字比对（pull/push 适配器）                   | PASS（注：`t675` 单体对「逐字段混搭」不敏感，见 O1） |
| 4   | 标签删除不复活 + 并集不丢       | `t677` 两条「我删的 / 对方删的标签不复活」；变异 M8 直接杀红                                                                                                      | PASS                                                 |
| 5   | 归档优先                        | `t677` 3 条归档用例（取消归档 × 远端仍归档 / 远端改归档时间 / 反向）；变异 M9 杀红                                                                                | PASS                                                 |
| 6   | 墓碑行不进合并、不复活          | 同步侧：`t680:115`：`serverCurrent` 为墓碑 ⇒ 不合并、走今日 stale、队列出队、本地行不被字段合并改动。「不进默认列表」属读侧查询过滤，本批未改动（范围外，未回归） | PASS（同步侧）/ 范围外（读侧列表过滤）               |
| 7   | 冲突面板条数与字段集不变        | `t682`：提醒组冲突记整组四字段；`t677`「conflicts 按 fields 顺序输出」                                                                                            | PASS                                                 |
| 8   | `mode='lww'` 逐字可用           | `t679:146`：`localStorage='lww'` ⇒ pull 不合并、只推 base、记 1 条整行 `pull-local-wins`、队列保留（与今日行为逐字一致）                                          | PASS                                                 |

---

## 九、C3-② 未做项判定

- `ViewObjectBase` **仍在** `packages/shared/types/index.ts:13`（`domain-task/src/application/viewobjects/task.ts:2` 仍深路径引用）。
- `scripts/layer-boundaries.json` 实键 = `_comment` / `version` / `assembly` / `legacy`，**确无** `domain-no-shared-deep` 段（全仓 `grep domain-no-shared-deep scripts/` 仅命中文档）。
- 结论：**不做合理**。C3-② 的前提「若 P2.1 已搬 `ViewObjectBase`」未成立（P2.1 = Issue #426，仍开放）；白名单段尚未建立，无条目可删。**不是漏做**。跟进：P2.1 落地时再建段并逐条清零。

---

## 十、观察项（不阻断放行）

| #   | 观察                                                                             | 依据                                                                                                  | 建议出口                                                    |
| --- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| O1  | `t675`「不得混搭」用例对「逐字段混搭」**不敏感**                                 | M4 关闭提醒组处理后 `t675` 仍绿，实际杀红的是 `t682`（整组四字段）与 `t855`（802 条）                 | 出口 B：补一条真正会产生混合组合的 pull 夹具                |
| O2  | parity 快照 import 新 `isAbsentStamp` ⇒ B5 漂移对 parity 不可见                  | M10 改坏谓词：domain 单测红、parity 仍绿                                                              | 出口 C：在报告/注释写明「B5 由 domain 单测守，不靠 parity」 |
| O3  | infra 经深路径 `@nao-todo/domain-task/src/domain/policies` 引领域（2 文件）      | `utils.ts:5`、`field-merge-protocol.ts:9`；`domain-task` 无 `exports` 字段，功能正常（构建/守卫全绿） | 出口 C：合法方向，记录即可；若将来加 `exports` 需同步       |
| O4  | `guard:ddd` **不覆盖** domain→infrastructure；该面由 `guard:layer-boundaries` 守 | M6：`guard:ddd` rc=0，`guard:layer-boundaries` rc=1                                                   | 出口 C：纠正 T856 判据表述，避免「ddd 应红」的误判          |
| O5  | AC11③ 字面判据（「只允许 infra wire 归一文件内 ≤2 处」）过紧                     | `next-occurrence.ts:62` 是合法的 remindRepeat 语义判断；`t608` 是 CSS 假阳性                          | 出口 C：arch 修订判据措辞（实质 0 违规）                    |

---

## 十一、遗留三出口

| 出口               | 内容                                                             |
| ------------------ | ---------------------------------------------------------------- |
| **A · 本批必修**   | **无**（0 阻断 / 0 数据风险 / 0 越界）                           |
| **B · 单独立项**   | O1（`t675` 混搭夹具强化）→ 建议并 `#423` 或新 Issue；由 PM 定    |
| **C · 接受并记录** | O2 / O3 / O4 / O5 写入合同或 PR 说明；C3-② 随 `#426`（P2.1）跟进 |

---

## 十二、范围外（未做）

- 未合并 PR、未改实现 / 测试 / 守卫；未碰移动端。
- 未跑 `electron-builder --dir` 可运行包（T856 只要求 `desktop:build` rc=0）。
- 未做真机 / 视觉走查（按项目分工由用户执行；本批无 UI 变更，故未产出用户验收清单）。
- 未创建新 Issue（发现均为观察项，处置权在 PM）。
- 工作区他人文档在制未提交（`docs/adr/…boundaries.md` · `docs/reports/…p3a-sync-policy-spec.md` · `docs/tasks-state.md` · 未跟踪 `docs/reports/2026-12-04-p3a-arch-review.md`）⇒ 按 AGENTS「非本 pathspec 的 tracked 未暂存改动不得直接提交」，本报告未自行 commit，待 PM 统一批提交或授权后 `git commit --only docs/reports/2026-12-04-p3a-qa-report.md`。