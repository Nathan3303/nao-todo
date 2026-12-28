# T886 先行用例清单 · Web 端申请持久化存储（navigator.storage.persist）+ 设置页三态文案

- 状态：先行用例（开发前定稿）· 更新：2026-12-28 · Owner：qa
- 指针：`.nao-fleet/tasks/T886-web-storage-persist/prd.md` §五 / §六 / §七（AC1–AC9）· `kickoff.md` · Issue #439
- 说明：本轮不跑测试；`T886-xx` 为目标用例（必跑，12 条），`REG-xx` 为既有设置页/启动/桌面行为回归（8 条）。

## 验证接缝确认

验证接缝：storage 服务单测（mock `navigator.storage` 的 `persist` / `persisted` / `estimate` + 平台判定注入/隔离，jsdom）+ 既有设置页 `SettingsLocalDataNotice` 挂载测试（注入/模拟服务状态，真组件）+ 启动接线与源码/文案静态契约（QA 确认 2026-12-28）

- 确认理由：PM 候选（storage 服务单测 + 设置页挂载）足够；补充启动接线（服务初始化调用点）与静态契约（桌面端不执行、文案禁用词、不新增控件/token）三层，不新增浏览器 E2E。
- 分层：共享/Web storage 服务（纯逻辑 + 浏览器 API 端口）→ 应用启动装配（不阻塞首屏）→ 设置页 presentation 挂载（三态文案）→ 静态契约（locale/源码/桌面端分支）。
- 桌面端（Electron）：以平台判定注入/构建别名抬高接缝，断言不调用 Web persist 且不渲染 Web 专属文案（不依赖真实 Electron 进程）。

## 覆盖矩阵（AC1–AC9 五组）

| 用例 ID | AC  | 组         | 类型         | 场景与断言                                                                                                                                                                                                                      | 夹具要点                                                                                                                       |
| :------ | :-- | :--------- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------- |
| T886-01 | AC1 | 主路径     | 目标（必跑） | Web 支持 `navigator.storage.persist` 且授予：初始化调用 `persist()` **恰好 1 次**；`persisted()` 返回 true 后状态为「已持久保护」类；启动接线确实触发该初始化                                                                   | mock `storage.persist`（resolve true）+ `persisted`（resolve true）；spy 调用次数；启动入口源码/调用点断言                     |
| T886-02 | AC1 | 主路径     | 目标（必跑） | 设置页渲染「已持久保护」态：真组件挂载读取服务状态，显示对应文案且不含内部词；其它既有本地数据说明条目仍在                                                                                                                      | 挂载 `SettingsLocalDataNotice`（或 data-panel 内）并注入持久状态；断言可见文案与结构                                           |
| T886-03 | AC2 | 主路径     | 目标（必跑） | 已持久化环境再次启动：`persisted()` 已为 true ⇒ **不调用 `persist()`**（调用数 0），直接读取状态并在设置页显示「已持久保护」类                                                                                                  | `persisted` resolve true、`persist` spy；断言 `persist` 0 次；多次初始化同会话仍 0 次                                          |
| T886-04 | AC3 | 异常       | 目标（必跑） | 不支持：`navigator.storage` 缺失 与 `storage.persist` 缺失两态 ⇒ 不报错、不抛异常、不阻塞初始化；状态「不支持」并显示对应提示文案                                                                                               | 两套 fixture（`storage` undefined / `{}` 无 persist，可带 persisted/estimate）；断言返回非失败、状态文案可见                   |
| T886-05 | AC4 | 异常       | 目标（必跑） | 支持但未授予：`persist()` 返回 false ⇒ 无错误；状态「未获持久保护」+ 提示可能被清理；**本会话不重复请求**（重复 init / 设置页重开 / 重新挂载 persist 仍只 1 次）                                                                | `persist` resolve false、`persisted` resolve false；同例内多次触发 init/挂载；断言调用数恒 1、无 unhandled                     |
| T886-06 | AC4 | 异常       | 目标（必跑） | `persist()` 抛错（同步 throw / Promise reject）⇒ 降级为「不支持/未知」文案，不向上抛、不崩溃、不阻塞；本会话不循环重试（再次 init 不追加请求）                                                                                  | `persist` throw/reject 两态；全局 unhandledRejection 监听；断言状态降级文案 + 调用数 1（或 0 若未尝试）+ 位于会话不重试        |
| T886-07 | AC5 | 边界       | 目标（必跑） | 桌面端（Electron）：即使 `navigator.storage.persist` 存在也不执行 Web persist 逻辑（调用数 0）；设置页不显示 Web 专属持久化文案，既有桌面行为不变                                                                               | 平台判定注入/模拟桌面；spy persist 0 次；挂载设置页断言无 Web 三态文案；既有桌面面板用例回归                                   |
| T886-08 | AC6 | 边界       | 目标（必跑） | `estimate` / `persisted` 缺失或抛错（各态：estimate 缺/throw、persisted 缺/throw）⇒ 降级「未知/不支持」文案、不崩、不阻塞；设置页仍可渲染                                                                                       | 四组子夹具；无 `unhandledrejection`；断言降级文案存在且无内部错误/堆栈裸露                                                     |
| T886-09 | AC6 | 边界       | 目标（必跑） | 超时/挂起不阻塞：`persist()`/`persisted()` 返回永不 resolve 的 Promise ⇒ 应用启动/设置页仍正常渲染，不阻塞首屏、不挂起初始化（异步执行）                                                                                        | `new Promise(() => {})` + fake timers；断言启动初始化调用不 await 卡住、设置页可挂载；不要求额外视觉 loading                   |
| T886-10 | AC7 | 负向闭环   | 目标（必跑） | 文案合规：三态文案中英齐备、说人话；**不出现「永久保存 / 永不丢失 / 保证不丢 / 绝对安全」**等夸大保证；**不裸露 `IndexedDB` / `persisted` / `navigator.storage` / `persist` / `estimate`** 等内部词（只扫 locale 值与渲染文本） | 静态扫描 zh-CN / en-US 新增文案值 + 渲染后文本；正则黑名单；断言三态文案键非空且语义对应已授予/未授予/不支持                   |
| T886-11 | AC8 | 负向闭环   | 目标（必跑） | 既有设置页布局不变：不新增控件/按钮/输入/区块；设置 IA 仍是既有 15 项与 4 分类顺序；本地数据说明仍为既有列表结构，仅文案补充；无新增 token/硬编码色值                                                                           | 静态对比 `SettingsLocalDataNotice` DOM 控件数/结构 + `settings-ia` 既有钩子集；diff 检查仅文案/locale/服务                     |
| T886-12 | AC9 | 设计一致性 | 目标（必跑） | 沿用 `nue-*` token 与既有文案风格、三态提示为纯文案（不新增 `design.md` 要求，PM 走查口径）；中英 locale 键齐备、无新 token 定义、对比/可读性走既有样式                                                                         | 静态断言只引用 `--nue-*` 既有 token / 新 locale 键在 types + zh/en 齐备；核对 PRD「不出 design.md」并在 qa-verify 记 PM 走查项 |

## 回归集（既有设置页 / 启动 / 桌面链路）

| 用例 ID | AC  | 类型 | 回归内容                                                                                                                                   | 既有覆盖指针                                                                                                                              |
| :------ | :-- | :--- | :----------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| REG-01  | AC8 | 回归 | 设置页本地数据声明既有内容（明文/设备即凭据/访问边界/浏览器清除/两端差异）与不写「加密」口径不回归（若为三态文案调整文案，按 PM 口径适配） | `local-data-notice.test.ts`                                                                                                               |
| REG-02  | AC8 | 回归 | 设置对话框信息架构不变：4 分类 / 15 项 / 钩子（`data-settings-nav` / `data-setting-id` / `data-settings-desc` / 危险区）与路径             | `settings-ia.test.ts` / `t750-rail-states.test.ts` / `narrow-form.test.ts`                                                                |
| REG-03  | AC8 | 回归 | 其它设置面板（账户/外观/提醒/桌面更新卡）既有行为不变（含窄屏/桌面端 `isDesktop` 分支）                                                    | `t750-account-panel.test.ts` / `t752-account-sections.test.ts` / `t737-desktop-update-card.test.ts` / `t531-reminder-settings-ui.test.ts` |
| REG-04  | AC5 | 回归 | 桌面端既有持久化/更新/窗口行为不变，Web 持久化逻辑对桌面端零副作用（不新增桌面调用/事件）                                                  | 桌面面板/壳层既有用例（`t737*` / `t750*` 等）                                                                                             |
| REG-05  | AC3 | 回归 | 启动/数据面既有初始化不回归：首屏渲染、同步启动、旧密文自愈、data-plane 既有行为不变且不被新逻辑阻塞                                       | 既有启动/data-plane/sync 相关用例全绿                                                                                                     |
| REG-06  | AC9 | 回归 | 既有 locale 完整性不回归：原键值不变、新增键 zh-CN/en-US/types 三处齐备（类型检查含在内）                                                  | `packages/shared/locales` 既有检查 + `vp check` 类型通过                                                                                  |
| REG-07  | AC8 | 回归 | 不改本地数据结构/存储键：无 IndexedDB schema/版本变更、无 localStorage 键改名或新增数据口径                                                | diff 检查（仅服务/文案/接线）+ 既有 storage 相关用例全绿                                                                                  |
| REG-08  | AC9 | 回归 | 设置页「数据与关于」折叠/展开、版本行与更新卡既有交互不变（挂载/文案钩子不因新文案堵塞）                                                   | `settings-ia.test.ts` / `t737-desktop-update-card.test.ts` / `data-panel` 相关用例                                                        |

## 夹具要点

1. **mock `navigator.storage`**：jsdom 默认无 storage API ⇒ 每例用 `Object.defineProperty(navigator, 'storage', { value, configurable: true })` 注入并 `afterEach` 还原；`persist`/`persisted`/`estimate` 独立 `vi.fn()` 控制 resolve/throw/缺失/pending。
2. **三态矩阵夹具**：
    - 支持且已持久：persist→true，persisted→true（已授予）；或 persisted 首读 false、persist→true 后再读 true（验证申请后状态刷新）。
    - 支持未授予：persist→false，persisted→false。
    - 不支持：storage 缺失 / persist 缺失（两套）。
    - 降级：persist throw/reject；persisted 缺失/throw/reject；estimate 缺失/throw；pending 永不 resolve。
3. **幂等/会话去重**：服务状态若是模块级单例 ⇒ 用例间用 `vi.resetModules()` + 动态 import 隔离；同会话内重复调用 init / 重新挂载设置页断言 `persist` 仍只 1 次（或未授予后 0 次追加）；`persisted()===true` 时 `persist` 0 次。
4. **异常不泄漏**：监听 `unhandledrejection` / 断言 Promise 不 reject；所有降级路径不向调用方抛错、不阻塞启动（init 不 await 浏览器 API 或外层 catch）。
5. **桌面端夹具**：按实现采用的平台判定注入桌面态（优先复用既有 `isDesktop` / 构建别名 seam），断言 `persist` 0 次且设置页无 Web 专属三态文案；若用构建期常量则静态契约断言桌面分支不引用 Web 文案/API。
6. **设置页挂载**：真组件挂载 `SettingsLocalDataNotice`（必要时 `SettingsDataPanel` 折叠展开），注入/模拟服务状态；断言三态文案可见、其它条目仍在；对照既有 `local-data-notice.test.ts` 保留明文/边界声明。
7. **启动接线**：静态断言应用启动入口调用 storage 服务初始化；行为用例调用服务 init 可复现 AC1/AC3/AC4/AC6；避免把异步结果 await 在首屏 gate 前。
8. **文案静态扫描**：只扫描新增 locale 值与渲染文本（不扫代码键名）；黑名单：`永久保存|永不丢失|保证不丢|绝对安全`、`IndexedDB|persisted|navigator\.storage|persist|estimate`；同时断言三态各有非空中文/英文文案。
9. **布局/控件守卫**：对比 `SettingsLocalDataNotice` DOM 无新增 button/input/select/新分区（仅文本节点/列表项文案补充）；settings IA 15 项/4 分类钩子集合不变；无新增 `--nue-*` token 定义。

## 风险与待确认

- **文案冲突（需 PM 口径确认）**：PRD AC1 提议「已持久保护」类文案，而既有 `local-data-notice.test.ts` AC17 明确断言页面不出现「受保护」（防明文存储虚假安全感）；两约束在同一设置区并存会冲突。建议文案用「浏览器已承诺保留本机数据 / 已持久保护（存储）」并明确是否放宽既有断言（只允许「持久保护」，仍禁「加密/已加密/加密保护」），本清单按「语义对应三态 + 不夸大 + 既有 AC17 明文/不加密约束」设计，具体措辞待 PM 落文案键后对齐。
- **桌面端平台判定接缝**：PRD 说桌面端不执行/或执行无副作用；实现须明确平台判定入口（`isDesktop` 注入或构建别名），否则「桌面不调用 persist」难以机械断言；若采用构建别名，补静态契约断言桌面 bundle 不引用 Web 持久化初始化。
- **「未知/不支持」状态口径**：AC6 允许降级文案为未知或不支持；实现须选定并与三态/文案键对应（避免出现四态但未定义）；本清单按「降级到不支持/未知可读文案」断言，具体键由 RD 交付时声明。
- **本任务不产 `design.md`**：AC9 按 PRD 仅 PM 走查文案；验收不要求 design.md 存在。