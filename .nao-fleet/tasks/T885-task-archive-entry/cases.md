# T885 先行用例清单 · 任务级归档增量（T768 增量版）

- 状态：先行用例（对齐范围纠偏版 PRD）· 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T885-task-archive-entry/prd.md`（2026-12-28 定稿 · AC1–AC12）· `arch-review.md` · Issue #438
- 说明：本轮不跑测试；`T885-xx` 为目标用例（必跑，13 条），`REG-xx` 为既有 T768/T795/T770 行为回归（11 条）。不预设字段实现（复用 `archivedAt`，无服务端字段变更）。

## 验证接缝确认

验证接缝：归档领域 / 仓储同步队列 + 可见性查询 + 组件挂载 + 源码/文案静态契约（QA 确认 2026-12-28）

- 分层：domain/usecase（`TaskUseCase.archive/unarchive` 幂等/子任务拒）→ infrastructure（`LocalTaskRepoImpl` / `cascadeProjectArchive` fake-indexeddb + `localDatabase.syncQueue`）→ 可见性查询（repo 默认列表 / `buildRootQuery` / `searchTasksPage` / `useSearch`）→ presentation（`task-multi-select-panel.vue` / `footer/index.vue` / 搜索行与详情徽标 真挂载 + 注入 handler/store）→ 静态契约（源码 grep / locale / `design.md` / `FEATURES.md` / ADR）。
- 不新增浏览器 E2E（视觉观感走用户人工验收清单）。

## 覆盖矩阵（新 PRD AC1–AC12 五组）

| 用例 ID | AC   | 组          | 类型         | 场景与断言                                                                                                                                                                                                                                        | 夹具要点                                                                                                               |
| :------ | :--- | :---------- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------- |
| T885-01 | AC1  | 主路径      | 目标（必跑） | 批量面板选中 3 个未归档任务 → 点「归档」轻确认 → 3 个任务全部归档并从常规视图默认列表消失；**整批只触发 1 次 `RefreshData`**（订阅/spy 调用次数 = 1，不是 3）                                                                                     | 面板挂载 + 真 store 3 任务；`subscriber.emit`/RefreshData spy 计数；归档后默认查询/搜索默认不含                        |
| T885-02 | AC2  | 主路径/异常 | 目标（必跑） | 批量部分失败（如选中含 1 个子任务被拒）：界面显示「已归档 X 项，Y 项失败」+ 可读原因（说人话、含错误码不外泄）+「重试失败项」；点重试**只对失败集**执行，成功项不重复调用；重试后全成功                                                           | 3 选中：2 个可归档 + 1 个子任务（或按任务 ID 注入 1 个失败）；记录 `archiveTask`/批量调用参数序；断言重试只含失败 id   |
| T885-03 | AC3  | 主路径      | 目标（必跑） | 搜索「包含已归档」打开：结果行与详情均以**图标 + 文案「已归档」+ 中性弱化色**三重冗余呈现；文案只用「归档/取消归档/已归档」，不裸露 `archivedAt` 等内部键名                                                                                       | 搜索 entry 真实挂载 + archived 任务 fixture；断言徽标 icon/文本/样式类三元组与 i18n 文案；详情页同口径                 |
| T885-04 | AC4  | 异常        | 目标（必跑） | 离线状态批量归档：本地立即生效（store/本地库 archived），任务进入既有同步队列（tasks upsert 脏项）；UI 不阻塞（isRunning 复位、无卡死/报错）                                                                                                      | fake-indexeddb + `LocalTaskRepoImpl`；断言 `localDatabase.syncQueue` tasks 项；离线开关/无网络桩 + 完成后 loading 复位 |
| T885-05 | AC4  | 异常        | 目标（必跑） | 离线批量归档后同步失败：本地已归档结果保留不丢；同步失败按既有机制给出可见反馈（不静默）；恢复在线后可重试/补齐                                                                                                                                   | 复用 T885-04 夹具，同步 push 失败/置离线；断言本地状态保留 + 可见失败反馈存在                                          |
| T885-06 | AC5  | 异常        | 目标（必跑） | 已归档任务详情尝试编辑/完成/收藏/评论/改期/删除/放弃：被只读门控拒绝（`ARCHIVED_READONLY` 拦截，store/repo 零写入）并给可读提示；**仅取消归档放行**                                                                                               | 详情/header/footer 挂载 archived 任务；写守卫调用 + 零写入断言；unarchive 例外通过并恢复可编辑                         |
| T885-07 | AC6  | 边界        | 目标（必跑） | 父任务未归档带子任务：归档父任务 ⇒ 子任务随父可见性隐藏（默认列表/搜索不含）；**子任务自身 `archivedAt` 仍为空/未写、无子任务队列脏项**；取消归档父任务后子任务恢复可见                                                                           | 父 + 2 子（含孙可选）夹具；断言父子默认查询均不可见、`child.archivedAt` 保持空、队列无子任务新增项                     |
| T885-08 | AC7  | 边界        | 目标（必跑） | 批量选中「已归档 + 未归档」混合执行归档：已归档者幂等跳过、无副作用（`archivedAt`/`updatedAt`/队列不变、无重复写入）；未归档者归档；无报错、无多余失败提示                                                                                        | 1 已归档（固定时间戳）+ 2 未归档；前后快照比对 + 调用次数；汇总成功数=未归档数（或按产品口径明确）                     |
| T885-09 | AC8  | 边界        | 目标（必跑） | 清单归档后再取消归档：清单内全部任务恢复（**含用户先前单独归档者**），与客户端/服务端现状一致；不写删除位、不误改他清单任务                                                                                                                       | 清单内 T1 活动 + T2 先前单独归档；归档清单→取消清单；断言 T1/T2 均恢复（`archivedAt` 清空、默认列表可见）              |
| T885-10 | AC10 | 负向闭环    | 目标（必跑） | 取消归档任务且原清单仍归档：任务回收集箱并给出可见提示（说明原清单仍归档）；归档 ≠ 删除 ≠ 放弃（不入垃圾桶、不计入已放弃、不改 `deletedAt`/`givenUpAt`）                                                                                          | 清单已归档 + 已归档任务；断言 `projectId='inbox'` + 提示文案；另查 isDeleted/isGivenUp 与垃圾桶/已放弃查询             |
| T885-11 | AC10 | 负向闭环    | 目标（必跑） | 归档 / 取消归档不改变任务内容字段与删除/放弃语义；删除/恢复/放弃/取消放弃既有链路行为不变（归档不入垃圾桶、不计入已放弃）                                                                                                                         | 归档前后内容快照（name/description/state/priority/tags/endAt/startAt）+ 既有 delete/restore/giveup 行为对照            |
| T885-12 | AC11 | 设计一致性  | 目标（必跑） | 批量面板归档按钮 / 失败提示与重试区 / 归档徽标：沿用 `nue-*` 组件与 token、无硬编码色值；文案说人话；三态走 `LoadingError`；窄屏不溢出；`design.md` 存在且 AC 逐条 PASS；键盘可达/focus 可见                                                      | 静态源码/locale 断言 + 组件挂载文案/结构 + `design.md` 核读；视觉观感留用户走查清单                                    |
| T885-13 | AC12 | 文档        | 目标（必跑） | `FEATURES.md` §2/§4/§18 与实现一致（无「任务无独立归档入口 / 无批量归档」等旧表述，写清批量归档、三重冗余、找回路径）；任务目录 `adr-task-archive-semantics.md` 落盘且决议含复用 `archivedAt` 零契约、不做父→子数据级联、取消清单归档恢复全部任务 | 读取指定章节 + grep 旧表述命中 0；ADR 文件存在且三条决议关键字齐全                                                     |

## 回归集（T768/T795/T770 既有行为；AC9 / AC1–AC10 回归面）

| 用例 ID | AC        | 类型 | 回归内容                                                                                                                                             | 既有覆盖指针                                                                                       |
| :------ | :-------- | :--- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| REG-01  | AC9       | 回归 | 详情「更多」单任务归档 / 取消归档入口与门控：未归档仅「归档」；已归档仅「取消归档」；清单已归档两项皆无+只读说明；子任务无归档入口；清单恢复入口回来 | `footer-archive-gating.test.ts` / `task-archive-wiring.test.ts` / `task-unarchive-wiring.test.ts`  |
| REG-02  | AC9       | 回归 | 单任务归档/取消归档用例层与仓储基线：幂等、清单已归档拒、子任务拒（`ARCHIVE_SUBTASK_FORBIDDEN`）、`projectId` 不变、`movedToInbox`、sortId 归一      | `task-archive.test.ts` / `task-unarchive.baseline.test.ts` / `local-task-archive.baseline.test.ts` |
| REG-03  | AC9       | 回归 | 单任务归档 handler 接线：成功触发 `RefreshData` + 成功提示；失败可读提示；`silent` 不发提示但归档/刷新仍发生                                         | `task-archive-wiring.test.ts` / `task-unarchive-wiring.test.ts`                                    |
| REG-04  | AC9       | 回归 | 搜索「包含已归档」开关：默认关排除、开可见、URL `archived=1` 往返、已归档标识可区分、已删除/已放弃恒排除、含已完成口径不变                           | `search-include-archived.baseline/wiring` / `t770-*` / `search-tasks` 既有用例                     |
| REG-05  | AC9 / AC8 | 回归 | 清单归档/取消归档级联既有行为：同事务、逐条 markDirty、跳过已归档、不越界他清单、不动删除位、取消恢复全部任务（与 AC8 一致）                         | `local-project-archive-cascade.baseline.test.ts`                                                   |
| REG-06  | AC9 / AC5 | 回归 | 已归档任务详情只读与写守卫：只读提示、编辑控件禁用、写方法被 `ARCHIVED_READONLY` 拦截、提示节流/本地化、唯一取消归档例外                             | `details` / `header` / `footer` 相关 / `use-task-view-object` / `archive-gate` 既有用例            |
| REG-07  | AC9       | 回归 | 批量面板既有操作不变：状态/优先级/截止日/移动清单/标签/删除/恢复/放弃/取消放弃、trashed 阻断、部分失败汇总、`useBatchExecutor` 语义                  | `use-batch-executor.test.ts` / 批量面板既有用例                                                    |
| REG-08  | AC9       | 回归 | 删除/放弃/恢复与垃圾桶、已放弃视图语义不变（归档不入垃圾桶、不计入已放弃）                                                                           | 既有任务删除/恢复/放弃相关测试                                                                     |
| REG-09  | AC9       | 回归 | 离线/同步既有词：离线本地生效 + 同步队列 upsert、失败可见、`archivedAt` 字段合并归档优先（`resolveArchivedAt`）、旧端兼容                            | `archive-conflict` / `policies-field-merge` / sync 既有测试                                        |
| REG-10  | AC9       | 回归 | 归档状态徽标/只读视觉既有基线（T795 灰阶/徽标/只读态）不回退；既有归档 i18n 文案不回归失真                                                           | T795 相关既有用例 / `messages` 归档键                                                              |
| REG-11  | AC9       | 回归 | 任务归档/取消归档成功与失败提示中英文齐备、可读（不裸露错误码/内部键名）；既有同步刷新事件在单任务路径仍为 1 次                                      | 既有 wiring i18n 断言 + 回归 selector                                                              |

## 夹具要点

1. **任务/清单工厂**：`makeTask(id, overrides)` 覆盖 `projectId/parentTaskId/archivedAt/isArchived/updatedAt/deletedAt/givenUpAt`；`makeProject` 覆盖清单归档态；每例隔离 store/repo/db，固定时间戳判断幂等。
2. **批量基准夹具**：3 个未归档顶层任务（AC1）；混合 1 已归档（固定 archivedAt/updatedAt）+ 2 未归档（AC7）；3 选中含 1 子任务（AC2 失败集 + 可读原因 + 只重跑失败集）；`RefreshData` 事件 spy 断言整批恰好 1 次（AC1/NFR）。
3. **父带子可见性夹具**：父未归档 + 子任务若干；归档父后断言默认查询父子均不可见、子任务 `archivedAt` 保持空且无子任务新增队列项（AC6 选 b，不写子任务）；另对照子任务直接归档仍被拒（回归）。
4. **离线与同步队列夹具**：fake-indexeddb + `LocalTaskRepoImpl`；操作后断言本地状态 + `localDatabase.syncQueue` 的 tasks upsert 项；离线/同步失败桩断言本地结果保留 + 可见失败反馈、UI 不阻塞（isRunning 复位）。
5. **清单取消归档夹具**：清单内 T1 活动 + T2 先前单独归档；归档清单→取消清单；断言 T2 与 T1 均恢复（现状一致），不误改他清单任务、不写删除位（AC8）。
6. **搜索/详情徽标夹具**：搜索 `includeArchived=true` 命中 archived 任务；断言结果行与详情均有图标 + 文本「已归档」+ 中性弱化色样式类/变量三元组；文案断言不出现 `archivedAt`/`isArchived` 等内部键名；已归档只读详情写操作被守卫拦截且仅取消归档放行。
7. **部分失败注入与重试**：按任务 ID 注入失败（子任务拒 / handler 可读错误）；断言提示含「已归档 X 项，Y 项失败」与可读原因；重试时调用集合仅失败 id，成功后不再重复已成功项。
8. **原清单仍归档取消归档**：清单归档 + 任务归档；取消归档任务断言 `projectId='inbox'` + 可见提示；`archivedAt` 清空；归档≠删除≠放弃字段与查询双证。
9. **文档/ADR 静态契约**：`FEATURES.md` §2/§4/§18 旧表述 grep 0（「任务无独立归档入口」「无批量归档」等）；存在 `.nao-fleet/tasks/T885-task-archive-entry/adr-task-archive-semantics.md` 且含三条决议（复用 `archivedAt` 零契约 / 不做父→子数据级联 / 取消清单归档恢复全部任务）；`design.md` AC 逐条 PASS。

## 风险与待确认

- **AC6 取 b（不做父→子数据级联）**：T885-07 按「子任务 `archivedAt` 不写、随父可见性隐藏」断言，不得把「子任务一并归档」写成数据写入期望；既有 `local-task-archive.baseline.test.ts` 第⑤例现状与本 AC 一致。
- **AC8 改与现状一致**：取消清单归档恢复全部任务（含单独归档者），不再要求区分任务级归档来源；`local-project-archive-cascade.baseline.test.ts` 既有恢复口径保持绿，不得反向添加「保留任务级归档」断言。
- **批量刷新聚合 vs 单任务路径**：AC1 断言整批 `RefreshData` = 1 次；单任务详情归档既有路径保持每次 1 次（REG-03），批量实现不得直接逐条复用 emit 造成 N 次。
- **AC12 ADR / FEATURES**：ADR 由 arch/rd 落盘、FEATURES 追平；若评审后文件名或章节调整由 PM 更新 PRD 后同步本条。