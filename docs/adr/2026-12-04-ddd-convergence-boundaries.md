<!-- ADR 骨架遵循 @.agents/templates/task/adr.md.example；实施清单/闸门/判定式全文已下沉 docs/reports/2026-12-04-ddd-convergence-review.md。 -->

# ADR：DDD 业务收敛的三条边界（组合根 / 内核 / 判定归属）

- 状态：**已接受（待落地）**：D1–D8 已由 PM 2026-12-04 裁定（见评审报告 §七）；P0（守卫 + 权威基线）已落地，P1–P3a 待落地
- 更新：2026-12-04
- Owner：arch-designer（`T821`）
- 指针：`docs/prds/2026-12-04-ddd-convergence.md` · `docs/reports/2026-12-04-ddd-convergence-review.md`（逐条结论 / 基线表 / AC 修订）

## 背景

- 三层「规则溢出」同时存在：展示层直引持久化（运行时穿刺 27 处）· 内核类型埋在 11.7k 行的 `shared` 杂物堆（够格内核仅 183 行）· 同步/冲突的业务判定住在 `persistence-sync`（6,762 行）。
- 现有守卫只有 3 条、无白名单机制 ⇒ 分层正确靠自觉；且「哪些位置算合法装配」从未被定义，导致每次评审都要重新争论。
- 用户 2026-12-04 已否决「跨仓共享业务包」方向，只做本仓收敛 ⇒ 需要的是**边界口径 + 机械判据**，不是新框架。

## 决策

**一、组合根唯一化**：`apps/web` / `apps/desktop/renderer` 视为展示层，**只有登记在 `scripts/layer-boundaries.json` `assembly` 段的 7 个条目**可 import `@nao-todo/infrastructure`；其余一律 CI 红。端运行态能力经**既有 `hooks/usecases/binding.ts` 扩展为端口**（实现在 `hooks/usecases/ports/**`，双端各一份），不新建门面层、不建第二套 usecase 入口。

**二、内核独立成包**：新建 `packages/kernel`（`@nao-todo/kernel`），**零 workspace 依赖**、可被所有包引用、不反向引任何人；内容为**固定清单**（183 行 / ≤20 导出：分页元数据、`Go<T>` 结果类型、可空类型、任务查询契约、去副作用的 JSON 对象值对象）。`shared` 降级为「展示与传输工具」，不回填内核语义。

**三、判定归属二分为「业务判定 / 协议判定」**：字段级合并（标量三方 / 提醒组原子 / 标签集合 / 归档优先 / 墓碑谓词）是**业务判定**，落 `packages/domain-task/src/domain/policies/**` 的纯函数（字段级合并实测只对 `tasks` × `upsert` 生效）；整行 LWW、OCC base、伪 stale、忽略字段集、桶映射、journal 存储、R/L/O 记账、空哨兵归一、恢复动作可用性是**协议判定**，留基础设施并保持纯函数可测。合并**执行**（P3b）本批不做。

**四、白名单机制**：单文件 `scripts/layer-boundaries.json`（`assembly` / `legacy` 两段，条目级 `(file, specifier, kind)`），六道机械校验：新增即红 · 失效即红 · 与 `git show HEAD:` 比条目数（不信文件内基线数字）· assembly 不许同时在 legacy · `components/**` 不得引 assembly · 扫 0 文件判失败。可按 rule 扩展到 `domain → shared 深路径`、`kernel 零依赖`。

## 理由

1. **业务匹配**：本仓是 C 端单产品、单团队、单会话舰队 ⇒ 边界要「能被脚本判死」，不能靠评审记忆；跨仓共享包已被否决，剩下的杠杆只有本仓分层。
2. **技术成熟度**：四条都是既有模式的直接套用（Composition Root / Shared Kernel 小型化 / 端口-适配器 / fitness function），无新框架、无构建改动。
3. **团队能力**：守卫脚本可复用现成 `guard-mobile-imports.mjs`（`stripComments` + specifier 正则 + 空转判失败），rd-infra 有成例。
4. **成本效益**：P0 一条守卫 ≈ 半天，换来「27 → 0」可机械追踪；内核 183 行独立包 ≈ 1 天，换来 `shared` 不再被领域层深引；P3b（执行上移）成本 10+ 人天且验证成本高于收益 ⇒ 明确不做。

## 对照过的备选模式

1. **维持现状（无新守卫，靠评审）** —— 适用：单包、单团队、边界争议极少的仓。代价：本仓已证伪（27 处穿刺积累于多次「临时接线」评审通过之后；守卫仅 3 条且无白名单）。**不采纳**：没有可机械验证的「只减不增」，任何搬迁都会回退。
2. **在 `apps/*` 内自建一层 `data/` 或 `services/`（端内分层）** —— 适用：端侧逻辑复杂、需要独立演进的仓。代价：本仓已有 `domain-*/application` + `presentation` 两层，再建一层 = 第三套入口，且 desktop/web 会各长一套。**不采纳**（判据：新增层必须能回答「它比现有 binding 缝多解决了什么」，答案是无）。
3. **门面全部放 `packages/domain-*/src/application`** —— 适用：门面只表达业务用例、双端语义一致。代价：27 处里 25 处是端运行态（同步状态/镜像/解锁/会话），需要新造 8–10 个端口接口放领域包 ⇒ 领域被基础设施概念污染，且必须带端分支。**不采纳**：违「领域层对 infra 引用 = 0」。
4. **内核留在 `shared` 的子路径（如 `shared/kernel/*`）** —— 适用：内核极小且 `shared` 有强约束。代价：`shared` 已 `private: true` 且被根桶/深路径混引，子路径无法阻止回填；「零依赖」无法变成包级不变量。**不采纳**：结构指标（< 220 行）无法自证。
5. **把整行 LWW / OCC 判定也上移到领域，或新建第 7 个「同步上下文」包** —— 适用：多持久化后端 / 多同步通道。代价：跨 7 表共享的策略上移必然造出跨上下文业务包，与「6 上下文 + 内核」模型冲突；内核禁业务分支 ⇒ 无处安放。**不采纳**：当前只有一种后端、一条通道，收益为零、风险为执行链路分散。
6. **P3b：合并执行上移** —— 适用：出现第二种持久化后端/通道、或跨包重复 ≥3 处、或组织上要求领域独立演进合并规则，且有 parity harness。代价：事务边界、base 推进、队列 revision、加密、journal、审计全留 infra，上移只挪「计划」⇒ 边界模糊、半落库风险、4 处调用点漏一处即双实现。**不采纳（本批）**：判据 4 条只满足 1 条（同包内 3 处调用）。

## 后果与风险

- 正面：穿刺数、内核体积、领域引用三项都变成 CI 可判；新会话接手时不再需要评审记忆。
- 负面：多一个 `ports/**` 目录与一份白名单文件要维护；每次搬迁必须同时删 `legacy` 条目（否则红）。
- 风险：端口层可能退化为第二套门面 ⇒ 由「`components/**` 禁引 assembly」+「一个能力一个导出」压住；`valuesEqual` / `sameSyncValue` 双实现收敛可能改变伪 stale 判定 ⇒ 必须先做差分用例（见评审报告 §二 Q5 前置小修）。

## 限制与已知边界

- 本 ADR 只管**本仓** `apps/web`、`apps/desktop`、`packages/*`；`packages/presentation-react`、`apps/mobile` 零改动（红线），移动端仍由 `guard:mobile-imports` 单独守护。
- 不覆盖服务端契约（`nao-todo-server`）、同步协议、Dexie schema。
- 类型依赖（`import type`）默认登记不计入运行时穿刺（待 D1 拍板）；未标 `type` 的裸命名导入一律按运行时计（fail-closed）。
- 内核清单是**上限**不是目标：不追求「行数越少越好」，只禁止清单外新增。
- **修订（2026-12-07，用户批准 D1）**：内核行上限 **220 → 250**、导出 **17 → 19**（新增 `valuesEqual` + `isAbsentValue` 两个符号，见 `docs/reports/2026-12-04-p3a-sync-policy-spec.md` §7 D1）—— 理由：`valuesEqual` 需被 infra / domain / presentation 三层共引且必须零依赖，只有 `@nao-todo/kernel` 满足方向合法性；上限是回归警报而非设计目标。**口径更正（2026-12-07，PM 追认）**：D1 批准时写的「17 → 18」为笔误（合同 §2.3 代码块本就声明两个符号），实测 `guard:kernel` = 236 行 / **19 导出**，仍在 ≤250 / ≤20 内。
- **修订（2026-12-08，#426 收尾 · PM 拍板）**：新增 **`packages/domain-base`**（`Entity` + `ViewObjectBase` 落点）—— 理由：内核已无额度（**236 行 / 19 导出**，仅余 1 个导出），`Entity` 依赖 `dayjs`（内核必须零依赖），`presentation` 被 `DOMAIN_FORBIDDEN` 排除；`shared` 侧 `entity` 迁移后不宜再承载「所有领域实体基类」语义。**内核上限与导出数不变**（仍 ≤250 / ≤20）。
- **修订（2026-12-08 同日）**：`domain → shared` 深路径依赖新增白名单段 **`domainSharedDeep`**（入 `scripts/layer-boundaries.json`，由 `guard:layer-boundaries` 裁决；新增即红 / 失效即红 / 增条即红）。当前登记 5 条（`query-options` ×3 · `unwrap-go-error` ×1 · `credential-codes` ×1），理由 = 共同下界；`session-renewal` / `checkin-window` 改走 `CheckInWindowPort`（必填构造参数），不再直引。
- **修订（2026-12-08，#426 条目 3）**：`guard:kernel` 的 `countLines` 改**逻辑行数**口径（`\n` 数 +（非空且不以 `\n` 结尾 ? 1 : 0）），基线 **236 → 244**（8 个文件各 +1；仍 ≤250）。理由：根 `.editorconfig` `insert_final_newline=false` + oxfmt 会主动删尾换行 ⇒「源文件必须以 `\n` 结尾」的断言与格式门禁硬冲突；而只数 `\n` 会让「压成单行」的文件计 0 行（静默少计）。**⛔ 不再宣称「等价 `wc -l`」**。
- 判据只对「新增」有效，不追溯历史（历史由 `legacy` 白名单逐条清零）。

## 相关指针

- 评审报告（逐问结论 / 穿刺基线表 / 内核清单 / AC 修订）：`docs/reports/2026-12-04-ddd-convergence-review.md`
- 上游 PRD：`docs/prds/2026-12-04-ddd-convergence.md`
- 既有相关 ADR：`docs/adr/2026-11-10-field-level-merge.md`（字段级合并的判定与基准）· `docs/adr/2026-11-03-sync-conflict-journal-crypto.md`（journal 明文边界）· `docs/adr/2026-09-24-project-archive.md`（归档语义）· `docs/adr/2026-09-23-barrel-import-surface-narrowing.md`（导入面收窄先例）
- 守卫成例：`scripts/guard-layer-boundaries.mjs`（`assembly` / `legacy` / `domainSharedDeep` 三段 + 空转判失败）· `scripts/guard-domain-isolation.mjs`（3 条现状，建议并入新脚本）· 已退场：`scripts/guard-mobile-imports.mjs`（2026-12-08 移动端下线，#434）
- 索引行（待归档时贴入 `docs/adr/README.md`）：

```text
| 2026-12-04 | [**T821 DDD 业务收敛边界（组合根 / 内核 / 判定归属）**](2026-12-04-ddd-convergence-boundaries.md) | **提议**：端组合根唯一化（7 条 assembly 白名单，其余禁引 `@nao-todo/infrastructure`）· 新建 `@nao-todo/kernel`（183 行 / ≤20 导出 / 零依赖，清单制）· 判定二分（字段级 5 条业务判定 → `domain-task/domain/policies`；整行 LWW/OCC/journal 等 9 条协议判定留 infra）· 白名单「只减不增」六道机械校验 · P3b 执行上移**不做** | ⏳ 提议（D1–D8 待 PM 拍板） |
```

## 参考来源

- [Composition Root · Mark Seemann](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) · 访问 2026-12-04 · 对象图组装只发生在组合根 ⇒ 决策一。
- [Bounded Context · Martin Fowler](https://www.martinfowler.com/bliki/BoundedContext.html) · 访问 2026-12-04 · 上下文边界须显式 ⇒ 决策三「业务 vs 协议」二分与拒绝第 7 个包。
- [Shared Kernel](https://ddd.fed.wiki.org/shared-kernel.html) · 访问 2026-12-04 · 内核须「显式边界且保持小」⇒ 决策二的清单制与导出上限。
- [Domain-Driven Design 摘录（Evans, PLoP 2002）](https://plopcon.org/pastplops/plop2002/final/DomainDrivenDesign_Excerpt_PLoP2002.pdf) · 访问 2026-12-04 · 统一上下文/持续集成前提 ⇒ 一包一 owner 在单会话舰队中应串行而非并行。