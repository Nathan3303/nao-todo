# PRD：DDD 业务收敛治理（边界止漏 → 内核抽取 → 规则归位）

- 状态：待确认（等待开工卡批准；架构评审 `T821` 进行中）
- 更新：2026-12-04
- Owner：PM
- 通道：`refactor`（内部重构，无面向用户行为变化；分批 PR，squash 合并）
- 指针：架构评估（待产出）`docs/reports/2026-12-04-ddd-convergence-review.md` · 证据脚本口径见本文「一」
- 成熟度来源：PM 静态体检（2026-12-04）＋ 用户 2026-12-04 决策「丢弃跨仓共享业务包，只做本仓收敛」

## TL;DR

- 做什么：把三层「规则溢出」按风险递增顺序收回来 —— ① 展示层穿刺持久化（**运行时 27 处**；另装配 5、类型依赖 2）② 共享内核被埋在杂物堆（够格内核 183 行，混在 `shared` 非测试 11,719 行里）③ 同步/冲突的业务判定住在基础设施。
- 给谁：维护者与 AI 舰队（降低返工与语义漂移），终端用户行为零变化。
- 成功标准：穿刺运行时白名单 **27 → 0**；领域层对基础设施的真实引用 = 0；内核包按清单独立成立且体积达上限；守卫条目 3 → 5。
- 不做什么：不整体重构、不拆服务、不先上事件总线、不动移动端、不改同步协议、不做跨仓共享包。

## 一、问题证据（静态体检，2026-12-04）

- **规模基线**（非测试 LOC）：领域层 **6,953** · 基础设施 **15,508** · web **28,553** · desktop **4,640**。业务规则层只有 web 的四分之一。
- **领域层结构齐备**：6 个限界上下文包，分层一致（`domain/{entities,valueobjects,services,repositories,types}` + `application/{usecases,viewobjects}`）；实体 19 · 值对象 29 · 领域服务 13 · 用例文件 40 · 仓储接口 13。实体有行为（如 `TaskEntity.star/unstar/updateSchedule`），非纯贫血。
- **穿刺 1（展示层 → 持久化）**：**基线 = 运行时 27**（web 25 / desktop 2），来自 arch 报告的逐文件表（`files 34 · assembly 5 · type 2 · runtime 27`）。web 命中 29 个文件中：2 装配（`binding.ts` / `data-plane.ts`）+ 2 类型依赖（`conflict-diff.ts` / `conflict-title.ts`）+ 25 运行时；desktop 5 个文件中：3 装配（`AppRoot.vue` / `binding.ts` / `use-desktop-session-renewal.ts`）+ 2 运行时穿刺（`initial-sync-gate.vue` / `unlock-gate.vue`）。
- **穿刺 2（领域层 → 基础设施）**：真实引用 **0**，但 `packages/domain-task/src/application/usecases/{task-check-item,task-comment}.ts` 留有 **2 处注释掉的** `@nao-todo/infrastructure` 导入（死代码，易被误复制）。
- **语义错位**：`persistence-sync` **6,762 行**（字段级合并 / 墓碑判定 / 覆盖策略）与 `persistence-local` **4,820 行**均大于领域层总量；其中「谁赢、是否墓碑、字段是否等价」属业务判定，现按技术层实现。
- **口径更正（arch `T821` 指出，已逐条复核成立）**：初稿三处错 —— ① `shared` 旧数 **8,900** 是漏加子目录；实测**非测试 11,719 / 含测试 18,569** ② desktop 旧数漏了 `.vue`（实为 5 处，含 2 处 UI 直引）③ 「538 行全搬」不成立：`desktop-update` 143 行是桌面 IPC 契约、`json-string` 90 行是序列化、`query-options` 68 行是 URL 序列化、`dialog-keys` / `storage-keys` 是 UI/设备键、`response` 是 HTTP 信封 ⇒ **内核改「清单制」+ 体积上限双保险**。
- **基线权威性口径（arch `T821` 追加，已采纳）**：① 守卫脚本必须输出**分项 + 逐文件清单**（`files` / `assembly` / `type` / `runtime`），AC3/AC4 只引用 `runtime` 分项；② 分类器必须有**夹具自测**（多行 `import type` / 行内 `{ type A }` / 混合 `{ f, type A }` → runtime / `export type` / 副作用与动态导入 → runtime）；③ 口径写进脚本头注释 + PR 描述（roots 写死、排除面写死、`*.d.ts` 当前不计、先剥注释后匹配），首跑限定干净工作树 + 固定提交；基线冻结后任何口径调整 = 改基线（需 PR 描述 + qa 复跑）。
- **golden（arch 独立实现，同口径跑两次一致）**：`files 34 · assembly 5（web 2 / desktop 3）· type 2 · runtime 27（web 25 / desktop 2）`。**脚本首跑若 ≠ 这组数，先逐文件 diff 对齐原因，不直接改 AC。**
- **内核被埋**：`packages/shared` **非测试 11,719 行** = `locales` 4,514 + `components` 3,703 + `reminder` 2,954 + `requester` 2,860 + `utils` 1,455 + `hooks` 866 + …；真正够格的内核只是其中一小段（逐项清单由 arch 报告给出，候选池 538 行）。该包为 `private: true`，且守卫不得不禁止领域层 import 其根桶 —— 即「共享包变垃圾桶」的现实样本。
- **闸门不足**：`guard:domain-isolation` 仅 3 条（禁根桶导入 / 禁展示组件 / 禁传输命名），**不检查**「展示层禁引持久化」「领域层禁引基础设施」⇒ 分层正确靠自觉。

## 二、目标指标

- **过程指标（唯一权威，只减不增）**：穿刺白名单条目数（引用 **runtime** 分项）**27 → 0**（web 25 + desktop 2）；`assembly` 5 与 `type` 2 不计入过程指标。
- **结构指标**：领域层对 `infrastructure` / `presentation` 的真实引用 = **0**；内核包按清单成立 + 体积达上限 + 单一出口。
- **闸门指标**：守卫条目 **3 → 5**（新增两条），白名单新增即 CI 红。
- **反指标（明确不追求）**：不用「领域层代码占比」当目标，避免为数字搬代码。

## 三、范围 / 非范围

**范围（分四批）**

- **P0 闸门与基线**：新增两条守卫 + 存量白名单（仅允许减）+ 清 2 处死注释导入。
- **P1 收口穿刺**：组 A（机械搬迁，约 8 处）→ 组 B（需在应用层补薄门面，约 9 处）→ 组 C（冲突/同步 UI，约 5 处，依赖 P3a）。
- **P2 内核抽取**：按 arch 清单新建内核包（**清单制**，非按目录全搬），定体积上限与唯一出口；`shared` 降级为「展示与传输工具」。
- **P3a 判定归位**：把同步/冲突的**纯判定**抽为领域服务纯函数（谁赢 / 是否墓碑 / 字段等价），存储与执行不动。

**非范围（含理由）**

- **P3b 合并执行上移**：动 `persistence-sync` 的写路径，风险高、影响同步契约 ⇒ **单独立项**，先出架构评估再决定。
- **事件化 / 事件总线**：当前跨聚合副作用少，做早了只是把耦合藏深。
- **拆服务 / 分层重写**：一次性大动作在本仓没有收益。
- **跨仓共享包 / npm 外发**：用户 2026-12-04 决策丢弃；理由 = 共享内核成本 ≈ 参与方 × 变更频率，跨仓收益被版本矩阵吃掉。
- **移动端**：`packages/presentation-react`、`apps/mobile` 零改动（红线）。
- **同步协议 / 服务端契约**：不因内部重构而变更。

## 四、用户场景

- **维护者（人）**：新增/修改一条业务规则时，能明确知道该落在领域层哪一处，而不是在 web 组件里加个 if。
- **AI 舰队（多会话）**：派单前可用守卫白名单判断「这块能不能动」；越界立刻 CI 红，不靠评审记忆。
- **终端用户**：无感。列表、同步、冲突处理、登录引导的行为与耗时不变。

## 五、业务规则（本任务的治理规则）

- 白名单**只减不增**：新增穿刺必须同批消除；条目失效（引用已消失）即视为可删，删除后才允许提交。
- 每个搬迁处必须给「调用点清单」（该动/该留两数），进 PR 模板既有字段。
- 领域层不得为「让展示层好用」而加方法；展示需求由应用层门面承担。
- 内核包**唯一出口**：禁止深路径导入；新增导出需说明「≥3 处使用 + 无业务分支」。
- web 与 desktop 双端装配差异（`@/hooks` alias）属既有机制，不得为搬迁而改机制。

## 六、NFRs

- **性能**：不引入额外运行时开销；门面层为薄转发，禁止在门面里做数据加工。
- **可测性**：每条守卫须有「改错必红」的反向用例；领域判定纯函数须可单测（无 IO）。
- **兼容**：迁移期双端构建与全仓测试必须全绿；不做破坏性 API 变更。
- **可观测**：进度只由白名单条目数与守卫结果体现，不新增埋点。

## 七、AC（验收判据，已按 `T821` 评审修订）

> 基线唯一依据：`docs/reports/2026-12-04-ddd-convergence-review.md` §一（逐文件表）。穿刺运行时口径 **27**（web 25 + desktop 2）；类型依赖 2（登记不计）；装配 5（desktop `use-desktop-session-renewal` 判装配）。

- **AC1（守卫有牙 · 口径）**：forbidden = `@nao-todo/infrastructure` **含全部子路径**；`assembly` / `legacy` 二分；新增一处运行时引用（assembly 之外）⇒ CI 红；`import type` / `import { type X }` 记为类型依赖，登记在案但不判红（未标 `type` 的裸命名导入按运行时计，fail-closed）。
- **AC2（只减不增 · 机制）**：条目数校验**与 `git show HEAD:scripts/layer-boundaries.json` 比对**（不信文件内自报数字）；新增即红；**条目失效（引用已消失）未删 ⇒ 红**；同一 (file, specifier) 不得同时出现在 `assembly` 与 `legacy`。
- **AC3（组分收口）**：组 A 6 + 组 B 18（web 18 + desktop 2）搬完 ⇒ 运行时白名单 **27 → 1**（web 25 → 1，剩 `use-conflict-ux.ts` 与 P3a 单实现同批）；desktop 2 → 0。
- **AC4（全量收口）**：P3a 完成后白名单 = 0；命中集 ⊆ `assembly` 清单（web：`data-plane.ts` / `binding.ts` / `ports/**`；desktop：`AppRoot.vue` / `binding.ts` / `ports/**` / `use-desktop-session-renewal.ts`）。
- **AC5（领域纯净）**：`packages/domain-*` 对 `infrastructure` / `presentation` 的**类型与值引用均为 0**（现有 2 处死注释导入已清）；P3a 后领域层不得再 import `isAbsentStamp` / 同步忽略集。
- **AC6（内核独立 · 清单制）**：`packages/kernel` 成立判据 = 清单内导出全部迁入 + 清单外一律不进 + 导出 **≤20** + 行 **≤220** + **零 workspace 依赖 / 零副作用** + 单一出口；`shared` 内不再存在领域语义导出。⛔ 不接受仅以行数达标。
- **AC7（双端一致）**：web 与 desktop 构建 rc=0；全仓测试 0 红；desktop 侧 `@/hooks` alias 未被破坏；desktop 两个 gate（`initial-sync-gate` / `unlock-gate`）同批收口。
- **AC8（行为零变化 + 判等单实现）**：列表/同步状态/冲突面板/登录引导/注销五条路径既有用例全绿；**pull 与 push 的 stale 判定必须调用同一纯函数**（P3a 前置：`valuesEqual` 与 `sameSyncValue` 收敛为一个）。
- **AC9（负向闭环）**：守卫变异自证 —— 新增越界必红 · **删掉一条仍有效条目必红** · 失效条目未删必红；由 `qa` 独立复验。
- **AC10（红线）**：移动端 `git status --porcelain -- packages/presentation-react apps/mobile` = 0 行；同步协议与 v6 schema 未动；ADR 索引行由 PM 归档时贴。
- **AC11（判等单实现）**：全仓只有一个「同步字段等价」实现，被 pull / push / 冲突展示共用（P3a 验收）。
- **AC12（kernel 零依赖守卫）**：`packages/kernel` 的 `package.json` 无任何 workspace 依赖，且有守卫证明（改错必红）。

## 八、上线闭环

- **分批交付**：P0 → P1(A+B) → P2 → P3a，每批一条 PR（squash），PR 内附「调用点清单」与白名单条目数变化。
- **门禁**：`vp check` 0 error · 全仓 `vp test --run` 0 红（报文件/例数）· 五守卫 rc=0（新增两条并入 `pnpm run guard:*` 与 CI `check`）· `webapp build` 与 `desktop:build` rc=0 · 移动端红线 0 行。
- **发布**：随下一 PATCH 发版（无用户可见变化，发布说明只写「内部结构调整」）。
- **回滚**：每批独立可回滚；守卫白名单文件按批递增删除，回滚只需 revert 该批。

## 九、变更治理

- **P3b 单独立项**：由 `arch-designer` 出评估（判定归属、代价、风险），PM 再定是否做、何时做。
- **一包一 owner**：内核包与各领域包的 owner 在批次内指定，跨包改动需 owner 评审（舰队角色映射由 arch 定）。
- **白名单维护**：文件头写明「只减不增」与基线数；每批更新基线并在 PR 描述给变化数。
- **机制守卫**：新增两条守卫纳入 `guard:*` 脚本族与 CI `check`，与既有五条同权。