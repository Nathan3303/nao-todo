# T857 · P3a 同步判定上移 —— 合同复核（arch · 只读）

- **结论首条**：**可否 = 能**（合同成立，可合并）。2 项非阻断修补 + 1 个 PM 追认点（见 §四/§五）。
- 分支 `refactor/421-p3a` · 顶端 `5fd253c7` · PR #427（draft）· 基线 `15bf65a6`（P2 合并）
- 对拍依据：`docs/reports/2026-12-04-p3a-sync-policy-spec.md`（**实现合同**）§一/§2/§三/§4.2
- 角色：验「同一处实现被抽空/换名还能否被抓住」；未改任何源码；未跑全仓测试（只跑目标用例 + 变异）。
- **ADR**：本批为**执行已批准决策**（D1–D4），无新增结构性决策 ⇒ **本批不需要 ADR**（仅需更正既有 ADR 的导出口径，见 §四 R-A）。

---

## 一、六问逐条判定

### Q1 判定一致性 —— **无语义漂移（pass）**

| 判        | 实现落点                             | 对拍结论                                                                                                                                     |
| :-------- | :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 标量   | `policies/field-merge.ts:31-52`      | `R==L⇒L` → 无基准/缺键⇒保守冲突 → `R==B⇒L` → `L==B⇒R` → 冲突，顺序与合同 §一 B1 逐字一致；`equals` 默认 kernel；不造字段表、不滤 `undefined` |
| B2 提醒组 | `policies/reminder-group.ts:23-54`   | `changedBy = !base‖缺键‖!equals`、两侧改且 `every` 同值取 R、否则整组取 winner 且 `conflict:true`（不混搭）；与 §B2 一致                     |
| B3 标签   | `policies/tag-set-merge.ts:17-52`    | `(L∪R)−两侧删集`、`String()` 判键、我的序在前、无基准保守冲突；与 §B3 一致                                                                   |
| B4 归档   | `policies/archive-conflict.ts:19-41` | 一空一非空取非空，否则回落 B1；与 §B4 一致                                                                                                   |
| B5 墓碑   | `policies/tombstone.ts:12-17`        | `isAbsentStamp = null‖''‖undefined`；`isTombstoned = !isAbsentStamp`；与 §B5 一致                                                            |

- `undefined` 过滤位置正确：仍在 **infra 调用点**（`sync-service.ts:901 / 1073`），领域侧原样返回（合同 §一 公共约定）。
- `serverOwned` / `sortId` 特例、字段表、忽略集均**未上移**（留在 `field-merge-protocol.ts`），符合 §一「留 infra」清单。
- 返回形态 `{value}/{values}+conflict` 与纯函数约束（零 infra import，仅 kernel + 同目录）成立（`grep ^import` 已核）。

### Q2 适配器是否只做搬运 —— **真搬走，非同层挪文件（pass）**

- 5 条判定体（`resolveScalarField`/`mergeReminderGroup`/`mergeTagSet`/`resolveArchivedAt`/`isAbsentStamp`）位于 `packages/domain-task/src/domain/policies/**`；infra `field-merge.ts`（**84 行** ≤90）只做 `mode`/排除/`serverOwned`/`sortId` 编排与 dispatch，协议配置拆至 `field-merge-protocol.ts`（90 行，无判定体）。
- `mergeBusinessFields` 调用面：2 个真实调用点（`sync-service.ts:890` pull、`:1062` push，`lwwWinner` 形状不变）+ 1 个适配器定义 = 合同 §一「3 处」；含义不变。
- 观察（非返工）：infra 以 `@nao-todo/domain-task/src/domain/policies` **深路径**跨包引领域内部。合同即此落点，类型检查可兜底；若后续加 `exports` map，建议登记 `./domain/policies` 子路径使其成为公共面。

### Q3 parity harness 的牙 —— **判定体有牙；共享谓词自引用（pass + 1 处残留）**

- 旧快照 `fixtures/legacy-field-merge.ts` 与 `07a171d7` 原 `field-merge.ts` **逐字相同**（`diff` 仅差头部注释 3 行 + import 来源），决策体非「指向新实现」。
- **我做的变异（红）**：`resolveScalarField` 的 `L==B ⇒ R` 改为 `⇒ L`，跑 `t855-field-merge-parity` ⇒ **1 failed**，`diffs` 命中 12 条矩阵索引（#156/157/168/169/180/181/192/193/204/205/684/685），已恢复原文件。⇒ R2「漏搬/改分支」必红成立。
- **自引用盲点（已实测）**：快照第 27–28 行 `isAbsentStamp` 取自 domain、`valuesEqual` 取自 kernel（均新单一来源）⇒ 变异 `isAbsentStamp`（删 `''`/`undefined` 归一）parity **仍绿**；但 `policies-tombstone.test.ts` 同变异 **3 red** ⇒ 共享谓词由专用用例兜住，未失守。
- 矩阵 802 条（B1 288 / B3 200 / B4 200 / B2 100 / 协议 10 / lww 4），覆盖 R2 所列维度。残留：无机械守卫阻止把 fixture 改成 `export { mergeBusinessFields } from '../field-merge'`（会自证绿）——建议 §四 R-C。

### Q4 判等口径落点 —— **kernel/infra 正确；展示层有第三份（同口径、非同源）**

- kernel `values-equal.ts:9/16` 为**唯一定义**；`sync-compare.ts:9`、`conflict-journal.ts:32` 均为 re-export（无再包一层）；`sameWireValue`（`sync-normalize.ts:42-48`）仅对 `remindRepeat` 做 `'none'⇄''/null` 字段级归一，其余直落 `valuesEqual`。
- **第三份**：`apps/web/src/components/sync/conflict-value-format.ts:63` 的 `isUnsetValue` 是独立定义（`null‖undefined‖''‖[]`），与 kernel `isAbsentValue` **今日语义一致、但不同源**；其测试（`__tests__/conflict-value-format.test.ts:17`）只自测、无与 kernel 的交叉等价断言 ⇒ 未来单边改动会静默漂移，正是 DEF-135「判等/展示不一致」复发面。合同 §2.4 AC11② 的 grep 口径（`isAbsentValue|isEmptySentinel`）**抓不到异名谓词**，属口径覆盖缺口（建议项，见 R-B）。

### Q5 键序裁定（D1 遗留） —— **本批不改可以**

- 现 canonical 对象分支仍 `JSON.stringify`（`values-equal.ts:23`）⇒ `{a,b}` vs `{b,a}` 判不等。
- **真实数据面不可达**：字段级合并只对 `tasks` 生效；`buildTaskPush` 合并域（`sync-service.ts:125-153`）全为标量或数组（`tags: string[]`、`remindWeekdays: number[]`），**无普通对象字段**；`valuesEqual` 的其余消费面也均按 task 字段逐值比较。⇒ 当前不产生键序假冲突。
- 边界：数组按序敏感（`tags` 序有意、B3 保留我方序；`remindWeekdays` 无显式归一，若服务端重排则可能判冲突——属数组序、非键序，且与本批无关）。
- **裁定**：本批不改。若未来对象型字段进入合并/差异域，再做键序无关深比较，**进 `#426` / P2.1**（不在 P3a）。

### Q6 C3-② 未做项 —— **「不做」成立**

- 条件为「**若** P2.1 已搬 `ViewObjectBase`」：P2.1 仍挂 `#426`，`ViewObjectBase` 仍在 `packages/shared/types/index.ts:13`，被 `domain-{task,project,tag,pomodoro}/src/application/viewobjects/*` 引用 ⇒ 条件为假。
- `scripts/layer-boundaries.json` 仅有 `assembly` + `legacy`（`legacy.entries=[]`），**不存在** `domain-no-shared-deep` 段（`grep` 仅命中 spec/评审文档）⇒ 无条目可删。故 C3-② 不做**成立**（与 `tasks-state.md:265` 自评一致）。

---

## 二、门禁 / 用例实数（本次实跑）

- `node scripts/guard-kernel.mjs` → `RC=0`：8 文件 / **236 行**（≤250）/ **19 导出**（≤20）。
- `pnpm run guard:ddd` → `RC=0`；`pnpm run guard:layer-boundaries` → `RC=0`（`files 12 · assembly 12 · type 0 · runtime 0`）。
- 目标用例：`t855-field-merge-parity`（1 文件/1 例）绿；变异后红、已恢复；`policies-tombstone` + `policies-field-merge`（2 文件/30 例）绿。
- 🤚 全仓门禁与全量测试**属 QA 面**，本复核不背书（合同 §4.1/§4.3 由 QA 复跑）。

## 三、影响面口径

- 逐文件定点读 + `diff` 对拍（B1–B5 / adapter / harness / 谓词消费面）；未用 codegraph 全图遍历（本任务是对文件级语义对拍，定点比对更精确）——按账号清单「影响面三段阶梯」的**回退**标注。

---

## 四、需返工 / 修补项（均非阻断）

| #       | 级别                | 内容                                                                                                                                                                     | 对应小节                                                                |
| :------ | :------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| **R-A** | 低（建议同 PR）     | ADR 修订条记「导出 17 → **18**」，实测 **19**（`valuesEqual` + `isAbsentValue`，guard 已 19）；更正 ADR 与合同 §2.3/§7 D1 的数字（仍 ≤20 绝对上限）                      | ADR `2026-12-04-ddd-convergence-boundaries.md` §修订；合同 §2.3 / §7 D1 |
| **R-B** | 低（建议挂 `#426`） | `conflict-value-format.isUnsetValue` 与 kernel `isAbsentValue` **同源化**（如 `export const isUnsetValue = isAbsentValue`）或补一条两谓词交叉等价用例，封 DEF-135 复发面 | 合同 §2.4 AC11② 口径 + DEF-135                                          |
| **R-C** | 低（建议）          | parity 快照把 `valuesEqual`/`isAbsentStamp` 旧体**内联**，或加断言「fixture 不得 import `../field-merge`」，消除「两边指向新实现」自证绿面                               | 合同 C2 出口判据 / §4.2 用例 5                                          |

> 以上均不改变运行行为、不影响本批合并；R-A/R-C 为判据/文档准确性，R-B 为口径单一化的遗留面。

## 五、需 PM 拍板的决策点

1. **D-Q4a（导出数追认）**：D1 批准为「17→18」，实现为 19（合同 §2.3 代码块本已声明 `valuesEqual` + `isAbsentValue` 两个导出，18 系笔误）。请**追认 19**（仍 ≤20）或要求把 `isAbsentValue` 收回/改私有。建议追认并改数字。
2. **D-Q5a（键序挂账）**：确认「对象键序判等」**本批不改**、记入 `#426`/P2.1 的待办（当前数据面无普通对象字段，无假冲突）。

## 六、交付检查清单

- 未过：无。
- 不适用：NFR 基线/架构图/里程碑（本任务为**合同复核**，非设计任务）；PR 评论（PM 指定产物为报告 + intercom 回执，非 PR Reviewer 角色）；新 ADR（无新增结构性决策）。
- 其余（模式对照不适用、影响面已走并注明回退、需求/风险已入报告）pass。

## 七、范围外（未做）

- **范围外（未做）**：未改源码/测试/守卫/配置；未 commit/push；未跑全仓测试与构建；未复查 C1 的 `'none'` 缺陷修复以外的新语义（按 QA 面）；未评估 P3b。