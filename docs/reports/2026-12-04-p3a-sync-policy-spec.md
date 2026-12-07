# T853 · P3a 同步判定的领域归位 —— 实现规格（只出规格，不写码）

- 状态：**规格稿（待 PM 批准后派实现）**
- 日期：2026-12-04 · Owner：arch-designer（`T853`）· 上游：`T821` 评审 §Q5 · ADR `docs/adr/2026-12-04-ddd-convergence-boundaries.md`
- 分支基线：`refactor/421-p3a` 自 `15bf65a6`（P2 已合并）
- 口径：**本文件是 P3a 的实现合同**；改动任何一条判定的语义 = 改合同（须 PR 说明 + 回归面全绿）
- 风险定位：本批**动同步语义**，四批中最高。故规格先定「判等唯一口径」与「行为绝不能变」两件事，再谈搬迁。

---

## 〇、结论摘要

| 项                   | 结论                                                                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上移判定             | **5 条**：标量三方 / 提醒四字段原子组 / 标签集合并集 / 归档优先 / 墓碑谓词                                                                                 |
| 落点                 | `packages/domain-task/src/domain/policies/**`（纯函数、无 class、`fields` 由 infra 传入、**零 infra import**）                                             |
| 判等 canonical       | **`valuesEqual` 语义**（`null ≡ undefined ≡ '' ≡ []`，`0`/`false` 不等价）；**`'none'` 不属于 canonical**                                                  |
| 判等唯一实现位置     | **`@nao-todo/kernel`**（`values-equal.ts`）——三层共用且方向合法；**代价：kernel 行数超现上限 220 ⇒ 需 ADR 修订（见 §7 D1）**                               |
| 发现一处**既有缺陷** | `isEmptySyncSentinel` 把**任何字符串** `'none'` 当空 ⇒ 任务名 `'none'` 与空名判等（伪 stale 误判 ⇒ 可能把真冲突判成 applied）→ 必须同批修 + 先写可失败用例 |
| 分批                 | **3 个提交**：① 判等收敛（含 `'none'` 缺陷修正）② 5 条判定上移 + infra 适配器瘦身 ③ 收尾（删死代码/守卫/文档）                                             |
| 是否具备开工条件     | **需先定 1 项**：`valuesEqual` 落 kernel 需你批准 kernel 上限 220 → 240（行）并允许导出 17 → 19（见 §7 D1）。定了即可开工                                  |

---

## 一、五条判定的精确规格

**公共约定（5 条共用）**

- 纯函数、同步（非 async）、无 IO、无日志、无 `Date.now()`；入参 `base / remote / local` 均为 `Record<string, unknown>`（**形状必须一致**：实体对实体，⛔ 不混实体与记录）。
- `fields = readonly string[]` 由 infra 传入（= `entityToPush(remote)` 键集 − 忽略集），领域侧**不自建字段表**。
- 返回 `{ value }` 或 `{ values }` + `conflict: boolean`；**不做写入、不做过滤 undefined**（那是 infra 适配器的事）。
- 判等一律用 kernel 的 `valuesEqual`（唯一口径，见 §2）。

### B1 · 标量三方合并

```ts
// packages/domain-task/src/domain/policies/field-merge.ts
export type MergeWinner = 'local' | 'remote'
export interface FieldDecision { value: unknown; conflict: boolean }

export const resolveScalarField = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    field: string
    winner: MergeWinner
    equals?: (a: unknown, b: unknown) => boolean // 默认 valuesEqual
}): FieldDecision
```

- **语义**：`R==L ⇒ 取 L`（无意义写消除）· 无基准或基准缺该键 ⇒ **保守冲突**（取 winner）· `R==B ⇒ L` · `L==B ⇒ R` · 三者两两不等 ⇒ **冲突**（取 winner）。
- **迁移源**：`packages/infrastructure/src/persistence-sync/field-merge.ts:145-164`（`decideScalar`）。
- **边界例**（`equals` = `valuesEqual`）：

| base    | remote       | local        | 期望                                                    |
| ------- | ------------ | ------------ | ------------------------------------------------------- |
| `x=1`   | `x=1`        | `x=2`        | `{2, false}`（R==B ⇒ L）                                |
| `x=1`   | `x=2`        | `x=1`        | `{2, false}`（L==B ⇒ R）                                |
| `x=1`   | `x=2`        | `x=2`        | `{2, false}`（R==L 取 L）                               |
| `x=1`   | `x=2`        | `x=3`        | `{3, true}`（winner=local）／winner=remote ⇒ `{2,true}` |
| 无 base | `x=2`        | `x=3`        | `{3, true}`（保守）                                     |
| `x=1`   | `x=null`     | `x=''`       | `{'' , false}`（**两边都空 ⇒ 相等**）                   |
| `x=1`   | `x=0`        | `x=false`    | `{false, true}`（**`0`/`false` 不是空**）               |
| —       | `name='Nao'` | `name='nao'` | 冲突（**大小写不同 ⇒ 不等价**）                         |

### B2 · 提醒四字段原子组

```ts
export const REMINDER_GROUP_FIELDS: readonly string[] = ['remindAt','remindRepeat','remindTime','remindWeekdays']

export const mergeReminderGroup = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    fields: readonly string[]          // 本次合并域里实际存在的组内字段（已剔除忽略集/墓碑）
    winner: MergeWinner
    equals?: (a: unknown, b: unknown) => boolean
}): { values: Record<string, unknown>; conflict: boolean }
```

- **语义**：**组内原子裁决**——仅一侧改 ⇒ 整组取该侧；两侧都改且值不同 ⇒ **整组冲突**（取 winner，⛔ 不得逐字段混搭）；都未改 / 两侧改成同值 ⇒ 整组取 `R`。
- **迁移源**：`field-merge.ts:55-57`（`FIELD_GROUPS`）+ `:235-260`（`decideGroup`）。
- **边界例**：
    1. 我改 `remindTime`、对方改整组 ⇒ 整组取对方，0 冲突；
    2. 双方各改 `remindRepeat` / `remindWeekdays` ⇒ **1 条冲突**（不得拼成「我的 repeat + 对方的 weekdays」）；
    3. 双方都改成相同值 ⇒ 取 `R`，0 冲突；
    4. 基缺失（无 `base`）⇒ 任一侧「有值」都视为已改 ⇒ 两侧都动即冲突（保守）；
    5. `remindRepeat: 'none'` × `null` ⇒ **视为相等**（`'none'` 是提示重复枚举的「不重复」值，见 §2.3）——该归一**在 infra 边界完成**，领域侧不感知 `'none'`。

### B3 · 标签集合并集

```ts
export const mergeTagSet = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    winner: MergeWinner
}): FieldDecision   // value: unknown[]（元素原样保留，按 String() 判键）
```

- **语义**：结果 = `(L ∪ R) − 我删的 − 对方删的`；按值去重；顺序 = **我的相对顺序在前**，对方**新增**项按对方顺序追加（确定性 ⇒ 幂等）。**元素级删除按存在性判定，不做元素级冲突**（并集恒有定义）。无基准 ⇒ 保守冲突（整组取 winner）。
- **迁移源**：`field-merge.ts:166-171`（`toTagList`）+ `:174-207`（`decideTags`）。
- **边界例**：
    1. 双方各加一个 ⇒ 并集，我的在前；
    2. 同一标签双方都加 ⇒ 去重，0 冲突；
    3. 我删的标签不复活（对方仍保留）；
    4. 顺序不同、集合相同 ⇒ 取我的顺序、0 冲突、幂等；
    5. 任一侧为 `[]` 与 `null` ⇒ **两边都空 ⇒ 相等**（`[] ≡ null`）。

### B4 · 归档优先

```ts
export const resolveArchivedAt = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    winner: MergeWinner
    equals?: (a: unknown, b: unknown) => boolean
}): FieldDecision
```

- **语义**：任一侧非空、另一侧为空 ⇒ 取**非空**（归档胜）；两侧同为空 / 同非空 ⇒ 落 B1 三方。
- **迁移源**：`field-merge.ts:213-227`（`decideArchivedAt`，依赖 `isAbsentStamp`）。
- **边界例**：
    1. 远端归档 × 本地未归档 ⇒ 取 R，0 冲突（其它字段照常合并）；
    2. 我取消归档 × 远端仍归档 ⇒ 取 R（**归档优先**，三方律会误取 L）；
    3. 两侧同空 ⇒ 按三方（R==L ⇒ 取其一）；
    4. 两侧都非空且不同 + 基准已知 ⇒ 三方冲突；
    5. `null` / `''` / `undefined` 三者互等（空时间戳口径，见 B5）。

### B5 · 墓碑谓词

```ts
export const isAbsentStamp = (value: unknown): boolean          // null | '' | undefined
export const isTombstoned = (entity: { deletedAt?: string | null }): boolean
// = !isAbsentStamp(entity.deletedAt)
```

- **语义**：`deletedAt` 有值 ⇒ 墓碑。**上游只上移谓词**；「墓碑在同步链路的优先级分支」（整行裁决、不进合并域、不复活）**留 infra**。
- **迁移源**：`packages/infrastructure/src/persistence-local/utils.ts:18-19`（`isAbsentStamp`）+ `field-merge.ts:71,111-114`（`TOMBSTONE_FIELD` / `isExcludedField`）+ `sync-service.ts` 的 `derivePulledAction` / 两支墓碑分支。
- **边界例**：`deletedAt: null` ⇒ false；`''` ⇒ false；`undefined` ⇒ false；`'2026-12-04T…'` ⇒ true；**`0` / `false` 不是合法时间戳，按字符串类型约束不进此谓词**。

### 迁移后 infra 侧调用点（3 处，形状不变）

| 位置                                                 | 现在                                                                    | 迁移后                                                                                                                                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sync-service.ts:872-990`（`applyPullFieldMerge`）   | `mergeBusinessFields({base, remote, local, fields, lwwWinner: winner})` | `mergeTaskFields({base, remote, local, fields, winner, mode, serverOwned})`（**同一个适配器导出名可保留**，减少改动面）                                                                   |
| `sync-service.ts:1043-1160`（`applyPushFieldMerge`） | 同上 + `lwwWinner:'local'`                                              | 同上                                                                                                                                                                                      |
| `field-merge.ts` 本体                                | 325 行（判定 + 协议常量 + 模式开关）                                    | **瘦身为适配器**（≈70 行）：`resolveMergeMode()` / `FIELD_MERGE_MODE_KEY` / `SERVER_OWNED_FIELDS` / `SORT_FIELD` / 忽略集过滤 / `undefined` 过滤 留此；5 条判定 → `@nao-todo/domain-task` |

**留 infra（不上移）**：`SERVER_OWNED_FIELDS`（协议事实）· `SORT_FIELD='sortId'` 且 `local===0 ⇒ 取 R`（协议）· `SYNC_COMPARE_IGNORED_FIELDS`（协议字段表）· `mode='lww'` 整行退化（回滚开关，读 localStorage）· 墓碑**分支**· `base` 补齐/退役（`augmentFieldBase` / `retiredBase`）· 事务/队列/记账。

---

## 二、判等收敛口径（**必须先做**）

### 2.1 现状：两套实现，语义重叠但不相同

| 实现            | 位置                                                                         | 空值集合                                       | 消费者                                                                                                      |
| --------------- | ---------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `valuesEqual`   | `persistence-sync/sync-compare.ts:20-44`                                     | `null` / `undefined` / `''` / `[]`             | `field-merge`、`field-base`、`edit-overwrite`、`sync-service`、`conflict-journal`（re-export）、`audit-log` |
| `sameSyncValue` | `persistence-sync/sync-normalize.ts:44-54`（含 `isEmptySyncSentinel:36-41`） | 上者 + **任意字符串 `'none'`（大小写不敏感）** | 仅 `syncPayloadMatchesServer`（伪 stale 判等）                                                              |

### 2.2 canonical = `valuesEqual`；`'none'` 不进 canonical

**理由（关键）**：`'none'` 是 **`remindRepeat` 字段的枚举值**（`domain-task/src/domain/constants.ts:10` `TASK_REMIND_REPEATS = ['none','daily',…]`），不是「通用空值」。现实现把它当**任意字段**的空值 ⇒ **任务名 `'none'` 会被判成空名**：

```text
payload { name: 'none' }   vs   serverCurrent { name: '' }
   isEmptySyncSentinel('none') === true ⇒ 两侧「皆空」⇒ 判等 ⇒ 伪 stale ⇒ 按 applied 处理
   ⇒ 真实冲突被当成「我的写入已生效」，本地 'none' 名永不落库、也不进冲突面板
```

这是**既有缺陷**（不是 P3a 引入），但收敛判等时必须一并修，否则会把缺陷固化成「唯一口径」。
**实测（不是读码推断）**：该模块无 import，可直接 node 跑：

```text
syncPayloadMatchesServer({ name:'none' }, { name:'' })            ⇒ true   ← 缺陷（应 false）
syncPayloadMatchesServer({ remindRepeat:'none' }, { remindRepeat:'' }) ⇒ true   ← 正确语义（保真）
syncPayloadMatchesServer({ name:'NONE' }, { name:'' })            ⇒ true   ← 大小写不敏感同样通配
```

**差异分类**

| 差异                                               | 性质                                | 收敛处置                                                                                                |
| -------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `null ≡ undefined ≡ '' ≡ []`                       | **有意**（业务「未设置」口径）      | 进 canonical                                                                                            |
| `0` / `false` 不算空                               | **有意**（计数器/布尔是真实业务值） | 进 canonical                                                                                            |
| 对象/数组按 JSON 深比较（`try/catch` 失败 ⇒ 不等） | **有意**                            | 进 canonical                                                                                            |
| 任意字符串 `'none'` ≡ 空                           | **历史意外**（应为**字段级**归一）  | **移出 canonical**：在 `syncPayloadMatchesServer` 内按字段归一 `remindRepeat` 的 `''`/`null` ⇄ `'none'` |
| 大小写不敏感（`'NONE'`）                           | **无证据的有意**（线上从不产大写）  | 删掉；若真出现按「不等」处理（fail-loud）                                                               |

### 2.3 唯一实现位置与签名

```ts
// packages/kernel/src/values-equal.ts
/** 业务值等价：空值集合 = null | undefined | '' | []（⛔ 不含 'none'，⛔ 0/false 不算空） */
export const isAbsentValue = (value: unknown): boolean
export const valuesEqual = (a: unknown, b: unknown): boolean
```

- **为什么放 kernel**：三个调用点跨三层（domain policy / infra 判等与记账 / 展示 diff），`kernel` 是唯一「零依赖且人人可引」的位置；放 `domain-task` 会让 infra 为 7 张表引任务上下文（语义错位）。
- **代价**：kernel 现 207 行（守卫口径 214）+ 本文件 ≈22 行 ⇒ 超现上限 220 ⇒ **需 ADR 修订到 240**（见 §7 D1）。导出 17 → **19**（仍 ≤20；2026-12-07 PM 追认：D1 原写 18 为笔误，代码块本就两个符号）。
- **三个调用点如何共用**：
    1. **字段级合并**（domain policy）：直接 `import { valuesEqual } from '@nao-todo/kernel'`；
    2. **冲突展示 diff**（`conflict-journal.ts:463` 的 `diffFields`）：同一 `valuesEqual`（`conflict-journal` 现已 re-export `valuesEqual`，改成 re-export kernel 即可，公共 API 不变）；
    3. **pull/push stale 判定**（`syncPayloadMatchesServer`）：`valuesEqual` + **字段级 wire 归一**（只对 `remindRepeat` 做 `''/null ⇄ 'none'`）。
- **`sync-compare.ts` 的命运**：删实现，改为 `export { valuesEqual, isAbsentValue } from '@nao-todo/kernel'`（保持既有 import 路径不断）——**零调用点改动**。
- **`sync-normalize.ts` 的命运**：`sameSyncValue` 改名 `sameWireValue`（或删掉、由 `syncPayloadMatchesServer` 内联），注释写明「只用于线上哨兵；业务值一律 `valuesEqual`」。

### 2.4 AC11 的机械验收判据

```text
① 定义点唯一：grep -rn "const valuesEqual" packages apps  → 恰好 1 处，且在 packages/kernel/src/
② 空值集合唯一：grep -rn "isAbsentValue\|isEmptySentinel" packages apps
   → 定义 1 处（kernel）；其余只能是 import / re-export
③ `'none'` 不再通配：grep -rn "=== 'none'\|toLowerCase() === 'none'" packages apps
   → 命中只允许出现在 `remindRepeat` 相关归一（≤2 处，且必须在 infra 的 wire 归一文件里）
④ 用例级：`name:'none'` × `name:''` 必须判**不等**（新增用例，先写红）
⑤ 用例级：`remindRepeat:'none'` × `''` 在**伪 stale 判定**中必须判**等**（既有 t644 保真）
```

---

## 三、分批与顺序（3 个提交，各自可独立回滚）

| 提交              | 内容                                                                                                                                                                                                                                                    | 回滚影响                                    | 出口判据                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **C1 · 判等收敛** | ① kernel 新增 `values-equal.ts`；② `sync-compare.ts` 改 re-export；③ 删 `conflict-journal` 内的重复定义；④ `sameSyncValue` → `sameWireValue` + `remindRepeat` 字段级归一（修 `'none'` 通配缺陷）；⑤ 新增 `name:'none'` 用例                             | 纯函数级；回滚 = revert C1，无数据迁移      | AC11 ①–⑤ 全绿；t644 两条绿；`grep` 判据过                                                |
| **C2 · 判定上移** | ① 新建 `domain-task/src/domain/policies/{field-merge,reminder-group,tag-set-merge,archive-conflict,tombstone}.ts` + `index.ts`；② `field-merge.ts` 瘦身为适配器（保留导出名 `mergeBusinessFields` 以免动 3 处调用点）；③ 删 domain 内不再需要的重复谓词 | 回滚 = revert C2，恢复旧 `field-merge` 实现 | `field-merge.ts` ≤ 90 行；t675/t677/t679/t680/t682 全绿；**parity harness 新旧逐字相等** |
| **C3 · 收尾**     | ① `isAbsentStamp` 只留一处（domain）+ infra re-export；② `guard:layer-boundaries` 的 `domain-no-shared-deep` 白名单删 `shared/types`（若 P2.1 已搬 `ViewObjectBase`）；③ 文档（评审 §Q5 标记已落地）                                                    | 可独立回滚                                  | 全仓门禁 + `vp check` 0 error                                                            |

**顺序不可交换**：C1 必须先做（你倾向正确）——上移后再收敛判等，等于把两套等价搬进领域层，且 C2 的 parity harness 会被判等差异污染。

---

## 四、回归面与新增用例

### 4.1 既有用例（守这五条，点名文件:用例）

| 判                 | 文件                                                                                      | 关键用例                                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 标量            | `packages/infrastructure/src/persistence-sync/__tests__/t677-field-merge-core.test.ts:29` | 「R==B ⇒ 取 L」「L==B ⇒ 取 R」「R==L ⇒ 取其一」「三者两两不等 ⇒ 冲突」「无基准且 R≠L ⇒ 保守冲突」「空哨兵：R=null × L=""」「conflicts 按 fields 顺序输出」 |
| B3 标签            | `t677-field-merge-core.test.ts:167`                                                       | 「双方各加一个 ⇒ 并集」「同一标签双方都加 ⇒ 去重」「我删的标签不复活」「对方删的标签不复活」「顺序差异 ⇒ 取我的顺序」「无基准且 R≠L ⇒ 保守冲突」           |
| B4 归档            | `t677-field-merge-core.test.ts:246`                                                       | 「远端归档 × 本地未归档 ⇒ 取 R」「我取消归档 × 远端仍归档 ⇒ 归档优先取 R」                                                                                 |
| B2 提醒组          | `t675-field-types-remind-group.test.ts:22`                                                | 「我改组外字段、对方改整组 ⇒ 整组取对方」「组内双方都改 ⇒ 1 条 + 不得混搭」                                                                                |
| 集成（pull）       | `t679-pull-merge-integration.test.ts:35/58/90/117/140`                                    | 同字段冲突取远端 / 落库守卫 / 本地胜支 / `undefined` 守卫 / `mode='lww'` 退化                                                                              |
| 集成（push stale） | `t680-push-merge-integration.test.ts:58/86/112/129/184`                                   | 无重叠 0 记账 / 同字段冲突 / 墓碑不合并 / 并发 revision / 漏捕写点                                                                                         |
| 伪 stale           | `t644-f09-pseudo-stale-equality.test.ts:156`                                              | 「伪 stale ⇒ 判 applied」「真 stale ⇒ 仍落账」                                                                                                             |
| 冲突字段集         | `t682-conflict-fields.test.ts:30/65/83/118/138`                                           | pull 两支 conflictFields / push stale / 提醒组整组四字段 / 保存侧对齐 / additive 去重                                                                      |

### 4.2 新增「先写可失败」用例

1. **`valuesEqual` 边界表**（`packages/kernel/src/__tests__/values-equal.test.ts` 或 `packages/shared/__tests__/`）：`null×undefined×''×[]` 全互等；`0×false` 不等；`0×null` 不等；对象键序无关；循环引用 catch ⇒ 不等；**`'none' × ''` ⇒ 不等**。
2. **`'none'` 通配缺陷**（infra）：`syncPayloadMatchesServer({name:'none'}, {name:''})` ⇒ **false**（现为 true ⇒ **先红**）。
3. **`remindRepeat` 归一保真**：`syncPayloadMatchesServer({remindRepeat:'none'}, {remindRepeat:''})` ⇒ **true**（防修 2 时把这条也改坏）。
4. **领域侧纯函数直测**（`packages/domain-task/src/domain/__tests__/policies-*.test.ts`）：把 t677 的矩阵在 domain 侧再跑一遍（**上移后领域函数必须能脱离 infra 单测**，这是 AC8 的本意）。
5. **parity harness**：同一 fixture 矩阵分别跑旧 `mergeBusinessFields`（git 历史快照）与新适配器，断言 `merged` 与 `conflicts` **逐字相等**（C2 出口判据）。
6. **墓碑谓词**：`isTombstoned({deletedAt:''})===false`、`{deletedAt:null}===false`、`{deletedAt:'2026-…'}===true`。

### 4.3 绝不能变（用户可感知）

1. **同一字段两端不同值 ⇒ 保留本地修改**（push `stale` 支 winner=`local`；用户看到的是「我的」）。
2. **两边改不同字段 ⇒ 自动合并、0 条冲突**（用户不会看到莫名冲突）。
3. **提醒四字段永不混搭**（否则出现「我的时刻 + 对方的重复规则」的非法组合）。
4. **标签删除不复活 + 并集不丢**（用户删掉的标签不会回来；对方新增不会丢）。
5. **归档优先**（我取消归档不会把远端的归档覆盖掉）。
6. **墓碑行不进默认列表、不复活**（删除不会因同步而「活过来」）。
7. **冲突面板条数与字段集不变**（`conflictFields` 内容与顺序一致；提醒组冲突记整组四字段）。
8. **`mode='lww'` 一键降级仍逐字可用**（回滚开关是真回滚，不是第二套算法）。

---

## 五、风险清单（最可能出错的 3 处 + 观测）

| #   | 风险                                                                                                   | 为什么最可能                                                 | 观测手段（出错第一时间红）                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **判等收敛改变伪 stale 判定** ⇒ 冲突数变化 / 真冲突被判 applied（**丢本地修改**）                      | C1 动的是所有判等的根；`'none'` 语义修正会改变「相等」的边界 | 新增用例 2/3 + `t644-f09` 两条 + 跑 `t679`/`t680` 全集；人工复核冲突条数变化（同一 fixture 前后对比）                                           |
| R2  | **上移后判决漂移**（`undefined` 过滤、字段顺序、`serverOwned`/`sortId` 特例漏搬）                      | 5 条判定散在 325 行里，漏一个分支不会报错、只会静默覆盖数据  | **parity harness**（新旧逐字相等）+ `t677` 全 18 条 + `t679`/`t680`/`t682`；`field-merge.ts` 行数 ≤90 作为「判定确已搬走」的结构信号            |
| R3  | **双实现/半迁移**（`field-merge` 有 3 处调用点 + `valuesEqual` 有 6 个 import 面，漏一处就有两份真相） | 仓内已发生过（`F2` 同族、`41 vs 12`）                        | `grep -c "mergeBusinessFields"` 只允许 1 个定义 + 3 个调用；AC11 的 ①–③ grep 判据；`guard:layer-boundaries`（domain 新文件必须零 infra import） |

**额外注意**：`conflict-journal.ts` 目前 `re-export valuesEqual`（`:32`），迁移后必须是「re-export kernel」而不是「再包一层」；否则 AC11 ① 会红。

---

## 六、明确不做（与 P3b 裁定一致）

- ❌ 合并**执行**上移（事务 / 队列 / base 推进 / 加密 / journal / 审计 / 网络）——P3b 已裁定不做。
- ❌ 整行 LWW / OCC base 判定上移（协议 + 时钟）。
- ❌ 伪 stale 消噪的**策略**不变（只换判等实现 + 修 `'none'` 通配）。
- ❌ `journal` kinds / 上限 / 淘汰 / 512 截断不变。
- ❌ 同步协议、服务端契约、Dexie schema 不变。
- ❌ 排序值 `sortId===0` 语义、服务端 owned 计数、`inbox↔userId` 桶映射——全留 infra。

---

## 七、需 PM 先补的前提（决策点）

| #                  | 决策                                                                                                        | 选项                                                                                               | 我的建议                                                                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D1（阻塞开工）** | `valuesEqual` 落 kernel 会使 kernel 超上限（现 207 行 / 守卫口径 214，加 ≈22 行 ⇒ ~236 守卫口径，上限 220） | (a) 修订 ADR：行上限 220 → **250**（导出 17→19 仍 ≤20）；(b) 放 `domain-task` 并让 infra re-export | **(a)**：kernel 是唯一「零依赖且三层共引」的位置；上限本就是回归警报不是设计目标（ADR §限制与已知边界已写明）。选 (b) 会让 infra 为 7 张表引任务上下文，语义错位 |
| D2                 | 是否同批修 `'none'` 通配缺陷                                                                                | (a) 同批（C1 内）；(b) 单独立项                                                                    | **(a)**：收敛判等时必然要动这段代码，单独立项会留下「已知会丢数据的判等」过夜                                                                                    |
| D3                 | `sameSyncValue` 处置                                                                                        | (a) 改名 `sameWireValue` 保留；(b) 内联进 `syncPayloadMatchesServer` 后删除                        | **(a)**：保留一处可单测的 wire 判等，便于 t644 类用例直接打                                                                                                      |
| D4                 | B5 墓碑谓词是否只留 domain 一处                                                                             | (a) 只留 domain，infra re-export；(b) 两处并存                                                     | **(a)**：AC5 的「字段表/谓词唯一来源」精神；infra 的 `isAbsentStamp` 改 re-export                                                                                |

> D1 一定，即可开工（C1 先行）。其余三项建议同批定，避免 C1/C2 期间反复改合同。

---

## 八、范围外（本文件未做）

- 未改任何源码 / 测试 / 守卫 / 配置；未 commit、未 push。
- 未跑测试或构建（只做静态核对 + 一次 `guard:kernel` 读数）。
- 未包含 P3b 规格、未包含 `ViewObjectBase` 搬迁（属 P2.1）、未包含 `domain-no-shared-deep` 其余 5 类 specifier 的清理计划（属 P3 清单）。