# T868 · 护栏小批独立复验（QA 报告）

| 字段      | 内容                                                                                                     |
| :-------- | :------------------------------------------------------------------------------------------------------- |
| 任务      | T868（`#426` G1/G2 · `#423` 收敛解 · `#428`）                                                            |
| 角色      | qa（独立复验，⛔ 未改实现、⛔ 未合并 PR）                                                                |
| 分支      | `chore/2026-12-08-guard-hardening`                                                                       |
| 复验 head | `36ea5715`（`fix(426): 正则候选位置排除注释起点`），含 `43689d64` / `a85bb959` / `449a9829` / `760b5f25` |
| 基线      | `origin/main` = `9c8d4b37`（`git fetch` 后实测一致，`origin/main ⊆ HEAD`）                               |
| PR        | #431（Draft，未合并）                                                                                    |
| 合同      | `docs/2026-12-08-guard-hardening/kickoff.md` · Issue `#426` G1/G2 · `#423`「期望」选项 2 · `#428`        |
| 结论      | **放行**（1 条 P3 残留缺陷已入册，不阻断本批；判据见 §6）                                                |

> 首条回答：**能否放行：能**。`#426` 可只关 G1/G2（母单留 3/4/5/6）；`#423` 可关「收敛解」——⛔ 但 Issue 里不得写「彻底解」，D1 残留须随关单留痕。

---

## 1. 跑了什么命令（逐字）

```bash
# 0. 环境与并发前提
git status --porcelain
git branch --show-current
pgrep -af vitest                      # 批末全仓跑前确认：无并发
git fetch origin
git rev-parse origin/main             # = 9c8d4b37d6258b08d4e08cdd1c41b76fd9375117
git merge-base --is-ancestor origin/main HEAD

# 1. 改前/改后守卫等价性（同一份最终 payload，只替换守卫实现）
git worktree add /tmp/gqa-before fb5a1e4d
rsync -a --delete --exclude=.git --exclude=node_modules ... ./ /tmp/gqa-before/
# /tmp/gqa-before 内用 fb5a1e4d 的 4 个守卫覆盖（去掉 scripts/lib/strip-comments.mjs）
for g in kernel layer-boundaries barrel-imports mobile-imports; do node scripts/guard-${g}.mjs; done

# 2. 对抗样例（仓库外 harness，未入库）
node /tmp/gqa-adversarial.mjs         # 31 例：G1/G2/#423/除法/残留/掩码等价
node /tmp/gqa-pm4.mjs                 # 14 例：PM 补测 4 条（三变体 before/mid/final）
node /tmp/fuzz-mask.mjs               # 666 组合掩码对照（新 vs 改前）
node /tmp/dbg-m1.mjs /tmp/dbg-m1b.mjs /tmp/dbg-m1c.mjs /tmp/dbg-m1d.mjs   # 真实仓掩码逐文件对照

# 3. 受影响面用例
pnpm exec vp test --run \
  packages/shared/__tests__/guard-kernel.test.ts \
  packages/shared/__tests__/guard-layer-boundaries.test.ts \
  packages/infrastructure/src/persistence-sync/__tests__/t675-field-types-remind-group.test.ts

# 4. #428 变异（改实现 → 必红；改完立即还原并核对 sha1）
#   M1 field-merge.ts 组分支置空 / M2 reminder-group.ts 改逐字段
#   M3a 断言 expected 删 remindWeekdays / M3b 两侧都删 / M3c REMIND_GROUP 删一项
pnpm exec vp test --run packages/infrastructure/src/persistence-sync/__tests__/t675-field-types-remind-group.test.ts

# 5. 变异：去掉 36ea5715 的注释起点排除（验证新夹具是否有牙）
pnpm exec vp test --run packages/shared/__tests__/guard-layer-boundaries.test.ts \
  packages/shared/__tests__/guard-kernel.test.ts

# 6. 批末全范围门禁（串行独占）
pnpm exec vp check
pnpm exec vp test --run
pnpm run guard:kernel
pnpm run guard:layer-boundaries
pnpm run guard:ddd
pnpm run guard:barrel-imports
pnpm run guard:mobile-imports
pnpm run guard:test-location
pnpm run guard:gate-pathspec
git status --porcelain -- packages/presentation-react apps/mobile
pnpm exec vp run webapp build
pnpm run desktop:build
```

---

## 2. 实测数字

### 2.1 全范围门禁（最终 head `36ea5715`，串行独占）

| 门禁                                          | 实测                                                                                                                    | rc  |
| :-------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :-: |
| `pnpm exec vp check`                          | **0 error** / 64 warnings（既有）/ **1706 文件** / 6.8s                                                                 |  0  |
| `pnpm exec vp test --run`（全仓）             | **512 文件**（511 passed · 1 skipped）· **4222 例**（4216 passed · 6 skipped）· **红 0** · 351.10s                      |  0  |
| `pnpm run guard:kernel`                       | **8 文件 / 236 行（限 250）/ 19 导出（限 20）**                                                                         |  0  |
| `pnpm run guard:layer-boundaries`             | **files 12（扫描 291）· assembly 12（web 9 / desktop 3）· type 0（web 0 / desktop 0）· runtime 0（web 0 / desktop 0）** |  0  |
| 　└ 基线比对（`BASE=origin/main`=`9c8d4b37`） | origin/main 条目 **0 → 0**（键 = `file::kind`）                                                                         |  —  |
| `pnpm run guard:ddd`                          | OK（domain 未引 shared 根桶 / 展示层组件 / `ResponseDataPagination`）                                                   |  0  |
| `pnpm run guard:barrel-imports`               | **1706 文件 · 1909 条 @nao-todo 导入 · 2709 个命名**，全部可解析                                                        |  0  |
| `pnpm run guard:mobile-imports`               | **72 个源文件**，0 命中                                                                                                 |  0  |
| `pnpm run guard:test-location`                | **504 个受检测试文件**均在 `__tests__/`（另 8 个移动端白名单未检查）                                                    |  0  |
| `pnpm run guard:gate-pathspec`                | OK                                                                                                                      |  0  |
| 移动端红线 `git status --porcelain -- …`      | **0 行**                                                                                                                |  —  |
| `pnpm exec vp run webapp build`               | `✓ built in 18.16s`                                                                                                     |  0  |
| `pnpm run desktop:build`                      | `✓ built in 20.39s` + `[guard:dist-comments] 117 个产物 / 9 条注释（打包器标注/第三方 banner），无中文注释、无内部编号` |  0  |

受影响面（改动直接触及的 3 个文件）：**3 文件 / 95 例 / 红 0**。

### 2.2 G1 掩码统一（等价性 + 对抗样例）

| 判据                                         | 实测                                                                                                                       |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| 单一实现                                     | `grep -rn "const stripComments" scripts/` = **1**（`scripts/lib/strip-comments.mjs:89`，导出名同含该串）                   |
| 真实仓「改前 vs 改后」守卫输出               | **逐字相同**，唯一差异 = barrel `扫描 1705 → 1706 文件`（差数 = 新增实现文件本身；注入 1 个空占位文件后改前亦为 1706）     |
| 四条守卫（kernel / layer / barrel / mobile） | 全部 rc=0；kernel `8/236/19` 与 layer `files 12 · assembly 12 · type 0 · runtime 0` 改前改后一致                           |
| 真实仓**掩码输出**逐文件对照（1702 源文件）  | 完全相同 775 · **新掩码更多 924**（旧把 `//`/`/*` 当「空正则」⇒ 注释正文裸露）· **新掩码更少 3**（旧把真实代码误当块注释） |

「新掩码更少」3 个文件 = 旧实现在**漏拦方向**的错误，新实现纠正（逐行证据）：

| 文件                                                        | 旧掩码错误                                                                                    | 新掩码                   |
| :---------------------------------------------------------- | :-------------------------------------------------------------------------------------------- | :----------------------- |
| `apps/mobile/lynx.config.ts`                                | 行注释内 `packages/*）` 的 `/*` 被当块注释起点，把第 23 行真实代码 `tsCheckerOptions: {` 掩掉 | 注释被正确掩码，代码保留 |
| `scripts/electron-smoke/checks/task-01-subtask-inherit.mjs` | 第 143 行真实 JSDoc + 代码被旧实现整体掩掉                                                    | 保留                     |
| `scripts/guard-layer-boundaries.mjs`                        | 第 537 行真实代码 `const assemblyConcrete = new Set([` 被掩掉                                 | 保留                     |

> 结论：掩码改动**没有把「漏拦」换成「过度掩码」**——两个方向都在收敛（多掩的是注释正文，少掩的是被误吞的代码）。

三项 G1 对抗样例（kernel 守卫视角）：

| 样例                                                              |    改前 `fb5a1e4d`     |             最终 `36ea5715`             |
| :---------------------------------------------------------------- | :--------------------: | :-------------------------------------: |
| ① 注释里写深路径 `// import … from '@nao-todo/kernel/src/golang'` | red（误红，G1 原缺陷） |                **green**                |
| ② 真越界紧跟注释                                                  |          red           |             **red**（未吞）             |
| ③ 字符串 / 模板里含 `/*`…`*/`（中间夹真越界）                     |          red           |       **red**（未把字符串当注释）       |
| ③b 字符串 / 模板内 `from '<spec>'` 文本                           |          red           | red（**既有口径**，旧新一致，见 §4 O1） |

### 2.3 G2 模板字面量动态说明符

| 用例                                                                                  | 实测                                                                                                                                              |
| :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| ``import(`@nao-todo/kernel/src/golang`)``（无插值）                                   | **红**：`kernel 禁深路径导入`（改前 `collectSpecifiers=[]` 漏拦）                                                                                 |
| ``import(`@nao-todo/kernel`)``（无插值·根入口）                                       | **绿**                                                                                                                                            |
| ``import(`@nao-todo/kernel/src/${base}`)``（含 `${}`）                                | **红**：`动态说明符无法静态校验 … fail-closed`；`interpolated=true`                                                                               |
| 含模板字面量 + 合法根入口 import                                                      | **绿**                                                                                                                                            |
| 模板 + 注释 + 正则混合（`/['"]@nao-todo\/kernel\/src/` + 模板 + 行注释 + 1 条真越界） | **恰好 1 条命中**，命中的是真实越界                                                                                                               |
| 「白名单留痕」                                                                        | **不存在白名单入口**（全量 fail-closed）；扫描面（`apps/**`、`packages/**`）内含插值动态说明符 **0 处**（`grep` + 守卫绿双向确认），即 0 既有噪声 |

### 2.4 `#423` 收敛解（检测力不回退 / 提升）

| 用例                                                                                                                                            |               改前 `fb5a1e4d`               |                                                                              最终                                                                               |
| :---------------------------------------------------------------------------------------------------------------------------------------------- | :-----------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| Issue 原例 `if (s) /[a/*]/` + 尾部块注释 + 中间越界                                                                                             |              **green（漏拦）**              |                                                                             **red**                                                                             |
| 反向对照：去尾部块注释                                                                                                                          |                     red                     |                                                                               red                                                                               |
| 反向对照：正则紧跟 `=`                                                                                                                          |                     red                     |                                                                               red                                                                               |
| `/[/*]/` / `/[\w/*]/` / `/[a-z/*]/` 紧跟 `if (s)`                                                                                               |            green / green / green            |                                                                       **red / red / red**                                                                       |
| `throw /[a/*]/`（`throw` 入前导关键词后）                                                                                                       |              **green（漏拦）**              |                                                                             **red**                                                                             |
| 除法反例：`throw foo / bar`、`a / b / c`、`if (ok) total / 2`、`while (x) x = a / b`、`if (s) fn() / 2`、`for (…) x = i / 2` + 注释 + 真 import |                     red                     |                                                            **red（全部仍检出，未把除法当正则起点）**                                                            |
| 真实仓 `guard:layer-boundaries`                                                                                                                 | files 12 · assembly 12 · type 0 · runtime 0 |                                                                          **完全一致**                                                                           |
| 掩码层 666 组合 fuzz（新 vs 改前）                                                                                                              |                      —                      | 新「少吞」60 组（修好）；新「多吞」20 组（**全部落在 §7 D1 残留族**：`await`/`void`/`new`/`delete`/`of` 等非候选前导 10 组 + 合法 JS 里本就非正则位置的 10 组） |

### 2.5 PM 补测 4 条（正则候选位置的注释）

变体：`before`= `fb5a1e4d`（#423 前）· `mid` = `760b5f25`（#423 后 / `36ea5715` 前，**回归窗口**）· `final` = `36ea5715`。

| 判据（kernel 守卫视角）                 | before | mid  |   final   | 期望  |
| :-------------------------------------- | :----: | :--: | :-------: | :---: |
| P1 `if (s) // 注释里写越界 import`      |  red¹  | red² | **green** | green |
| P2 `throw // 同`                        |  red¹  | red² | **green** | green |
| P3 `if (s) /* 块注释里写越界 import */` |  red¹  | red² | **green** | green |
| P4 注释后紧跟真实越界                   |  red   | red  |  **red**  |  red  |
| P4b `throw //` 后紧跟真实越界           |  red   | red  |  **red**  |  red  |
| P4c 块注释后紧跟真实越界                |  red   | red  |  **red**  |  red  |

① `before` 因 **G1 原缺陷**（整体不掩码）而红；② `mid` 因 `//` / `/*` 被当「空正则」而红（**`760b5f25` 引入的回归**，`36ea5715` 已修）。

layer 侧同位置（注释里的 `@nao-todo/infrastructure/...` 说明符）：

| 判据                                                   | before | mid                      |               final                |
| :----------------------------------------------------- | :----: | :----------------------- | :--------------------------------: |
| L1 `if (s) // …`                                       | empty  | **漏出说明符（未掩码）** |             **empty**              |
| L2 `throw // …`                                        | empty  | **漏出说明符**           |             **empty**              |
| L3 `if (s) /* … */`                                    | empty  | **漏出说明符**           |             **empty**              |
| L4 注释后紧跟真 infra 越界                             |  real  | real                     |              **real**              |
| 正向保真：`/[a/*]/` 正则、`a / b / c` 除法、普通行注释 |   —    | —                        | 正则保留 / 除法不受影响 / 注释掩码 |

「新夹具是否有牙」变异：删掉 `src[i+1] !== '/' && src[i+1] !== '*'`（回到 `760b5f25` 行为）⇒ `guard-layer-boundaries.test.ts` **3 failed | 89 passed（92）**（① ② ③ 全红），还原后复绿、sha1 核对一致。

### 2.6 `#428` 用例有牙（变异实数）

基线：`t675-field-types-remind-group.test.ts` = **3 passed**。

| 变异                                                   | 结果       | 结论                                                                       |
| :----------------------------------------------------- | :--------- | :------------------------------------------------------------------------- |
| M1 `field-merge.ts` 提醒组分支置空（不写回、不记冲突） | **3 failed | 0 passed**                                                                 | 必红 ✅                                                       |
| M2 `reminder-group.ts` 改逐字段（标量语义）            | **1 failed | 2 passed**（新增用例 C 红，A/B 仍绿）                                      | 必红 ✅，且证明**新用例**才对该变异敏感（正是 `#428` 的缺口） |
| M3a 值断言 `expected` 删 `remindWeekdays`（单侧）      | **1 failed | 2 passed**                                                                 | 必红 ✅（`toEqual` 严格形状，非模糊匹配）                     |
| M3c `REMIND_GROUP` 常量删一项（conflictFields 断言）   | **1 failed | 2 passed**                                                                 | 必红 ✅                                                       |
| M3b 值断言**两侧**都删 `remindWeekdays`                | 3 passed   | 见 §4 O2（测试弱化不可自证，但 `conflictFields` 四字段断言仍钉住组作用域） |

每次变异后立即从 `/tmp/mut-bak/` 还原并 `sha1sum` 核对（三文件 sha1 与基线一致），`git status --porcelain` 干净。

---

## 3. 未覆盖项与理由

| 未覆盖                                     | 理由                                                                                                             |
| :----------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| 视觉 / UI 呈现验收                         | **不适用**：本批仅守卫脚本 + 测试，无界面 / 交互 / 文案改动，故无用户验收清单产出。                              |
| 桌面端可运行包（`electron-builder --dir`） | 本批无运行时 / 打包配置改动（`desktop:build` 编译 + 产物注释守卫 rc=0 已足够）；若 PM 要求产物级复核再补。       |
| `#426` 条目 3/4/5/6、`#423` 彻底解         | kickoff 明确「本批不做」（用户已定）。                                                                           |
| 真实仓历史提交的全量回归                   | 门禁口径为「当前 head + `origin/main` 基线比对」，未做历史提交矩阵（无必要：改动面 = 4 个脚本 + 3 个测试文件）。 |

---

## 4. 缺陷与观察

### D1 · P3（不阻断本批，须入册）· `#423` 收敛解之外的残留绕过（正则前导标识符族）

- **判据**：`stripComments` 的 `/`→正则候选集仍不含 `await` / `void` / `new` / `delete` / `of` 等**能合法前导正则字面量的标识符**；这些位置的正则若字符类内含 `/*`，且更靠后有块注释提供 `*/`，中间真实越界 import 会被整体掩码 ⇒ 守卫报 OK（漏拦）。
- **严重度**：**P3**（与 `#423` 自身对同类形态的定级一致：需 4 条件同时成立、仅静态守卫漏报、无运行时/数据后果、仓内两扫描根 0 触发）。
- **复现（实测绿 / 应红）**：

```ts
// apps/web/src/x.ts
async function f(s: string) {
    await /[a/*]/.test(s) // `/` 紧跟 `await`（不在候选集）⇒ 判除法；类内 `/*` 被当块注释起点
}
import { x } from '@nao-todo/infrastructure/src/persistence-local/session/local-session'
/* 尾部注释 */ // 提供 `*/` ⇒ 上一条 import 被整体掩码
```

其它等价形态（均实测绿）：`void /[a/*]/`、`for (const m of /[/*]/.exec(s))`、`new /[/*]/`、`delete /[/*]/.x`。

- **归属**：`760b5f25` 与 `36ea5715` 之前 `[a/*]` 形态即已存在（改前/改后掩码输出一致 ⇒ **非本批引入**）；`36ea5715` 把 `[/*]` 形态也纳入可绕过面（fuzz 20/666 组，全部在此族）。
- **处置建议**：⛔ 不得据此 REJECT 本批；随 `#423` 关单留痕，或另开 Issue 承接（彻底解 = 换 `es-module-lexer` / `oxc-parser`，kickoff 已明确不在本批）。

### O1 · 观察（既有口径，非本批引入）· 字符串/模板**内容**里的 `from '<spec>'` 文本

`collectSpecifiers` 保留字符串 / 模板原文（说明符本身就在字符串里），因此**文本内容**里出现 `from '@nao-todo/kernel/src/golang'` 也会被当说明符。改前 / 改后行为逐字一致（实测 `same`），非本批回归；仅提示未来写夹具时注意。

### O2 · 观察 · `#428` 值断言的「两侧同时删字段」不可自证

M3b（`expected` 与 `actual` 两侧都删 `remindWeekdays`）仍全绿——任何测试被同步弱化都无法自证，属普遍现象；本用例的组作用域另有 `conflictFields` 四字段断言（M3c 必红）兜底，故不构成判据缺口。

---

## 5. 与 PM 派单的逐条对照

| 派单项                                                              | 结果                                                                                       |
| :------------------------------------------------------------------ | :----------------------------------------------------------------------------------------- |
| 1 G1：1 处定义 + 三/四方等价性 + 3 对抗样例                         | ✅ §2.2（等价性逐字相同；① 绿 ② 红 ③ 字符串/模板 `/*` 不当注释；另附掩码级 1702 文件对照） |
| 2 G2：无插值红 / 插值「拦 + 白名单留痕」/ 合法绿 + 混合构造         | ✅ §2.3（拦 ✅；**无白名单入口**、0 噪声；混合构造只命中真越界 1 条，互不吞）              |
| 3 `#423`：真实仓不回退 + throw/除法 + Issue 三例与三形态 + 自造残留 | ✅ §2.4（真实仓数字一致；除法 6 例全红未被吞）+ ⚠️ **D1 残留已找到（P3）**                 |
| 4 `#428`：两处实现变异 + 断言删字段                                 | ✅ §2.6（M1 3 红 / M2 1 红 / M3a、M3c 各 1 红；实数已给）                                  |
| 5 批末全范围门禁（串行独占）                                        | ✅ §2.1（先 `pgrep -af vitest` = 空；全仓 512 文件 / 4222 例 / 红 0；双构建 rc=0）         |
| 6 收口判定                                                          | ✅ §7                                                                                      |
| 补测：正则候选位置的注释 4 条                                       | ✅ §2.5（final 全过；并定位 `760b5f25` 回归窗口、`36ea5715` 修复有效且夹具 3 红有牙）      |

---

## 6. 收口判定（判据，关单权在 PM）

### `#426` —— **可只关 G1/G2**（母单保留 3/4/5/6）

- G1：注释先掩码 → 注释里的深路径不再误红；单实现（1 处定义）且四条守卫共用；真实仓等价性逐字相同。**判据充分**。
- G2：无插值模板按静态判（深路径红 / 根入口绿）；含 `${}` fail-closed 拦截；扫描面 0 处噪声；混合构造不互吞。**判据充分**。
- ⚠️ 关单说明须写明：**含插值无白名单入口**（全量 fail-closed）。若 PM 的验收口径要求「白名单留痕」机制存在，则 G2 还差一个显式豁免口 ⇒ 记「待定」，**不阻断**（当前 0 处使用，无实际噪声）。

### `#423` —— **可关「收敛解」**，⛔ 不得写成「彻底解」

- 已证：Issue 三例 + `/[/*]/`·`/[\w/*]/`·`/[a-z/*]/` 三形态 + `throw` 形态全部由绿转红；除法样例不回退；真实仓计数不变。
- 未证（D1）：`await` / `void` / `new` / `delete` / `of` 前导的正则族仍可绕过（P3，非本批引入，同族 4 条件）。
- 判据：关单时**必须**把 D1 作为已知残留写入 Issue（或另开 Issue 承接），否则等于把 P3 残留洗成「已彻底解决」。

---

## 7. 放行结论

**放行**（本批 = 4 个守卫脚本 + 3 个测试文件 + 1 个新增实现文件；无业务 / 移动端 / 服务端契约改动）。

- 门禁：全范围 10 项全绿（§2.1），双构建 rc=0，移动端红线 0 行。
- 已知残留：**D1（P3）**，不阻断；`#426`/`#423` 关单按 §6 口径留痕。
- 未覆盖：§3（均为「不适用 / 明确不做」）。