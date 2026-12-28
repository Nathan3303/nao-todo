# PRD · Web 端申请持久化存储（降低浏览器清理数据风险）

- 任务：**T886** · 分支 `feat/439-web-storage-persist` · 类型：`feat`
- 状态：待确认 · 更新：2026-12-28 · Owner：PM
- 成熟度来源：用户 2026-12-28 确认方向 A（ask-me 选「全做 A+B+C+Z」）
- 证据指针：`FEATURES.md` §12 / §18（「Web 存储可被浏览器驱逐（未申请 `navigator.storage.persist`；Safari ITP 约 7 天）；桌面已持久化」）

## TL;DR

- **做什么**：Web 端调用 `navigator.storage.persist()` 申请持久化存储，并在既有设置页的存储说明处显示当前状态。
- **给谁**：Web 端用户（尤其 Safari / 存储紧张环境）。
- **成功标准**：支持时申请持久化并正确反映状态；不支持 / 未授予时不报错不阻断；桌面端行为不变。
- **不做什么**：不做本地加密；不承诺数据永不丢失；不做备份 / 导出；不加新界面布局或控件。

## 一、问题证据

- 现状（`FEATURES.md` §12 / §18）：Web 端未调用 `navigator.storage.persist`，浏览器在存储紧张或 ITP 下可能清掉本地 IndexedDB 数据；桌面端已持久化。
- 影响：Web 用户的数据可能被驱逐，且用户无从得知当前是否受保护。
- 反证：桌面端无此问题；Web 数据持久化受浏览器策略限制，本需求只做「申请 + 告知」，不保证结果。

## 二、目标指标

- Web 初始化时向浏览器发起持久化申请（支持时），获得 `persisted() === true` 时状态为「已持久保护」。
- 状态可见：既有设置页存储说明处显示三态之一 —— 已持久保护 / 未获持久保护 / 不支持。
- 不重复打扰：已授予后不重复弹申请；未授予时不循环重试。

## 三、范围 / 非范围

- **范围内**：Web 端持久化申请逻辑（幂等）· 状态读取 · 既有设置页存储文案补充（纯文案）。
- **非范围**：
    - 本地数据加密 —— 理由：桌面端已明文化（见 `README.md`），加密是独立大需求。
    - 备份 / 导出 / 云备份自动化 —— 理由：需另立需求定义存储与恢复口径。
    - 浏览器扩展 / PWA / Service Worker 推送 —— 理由：已登记为非目标。
    - 桌面端（Electron）改动 —— 理由：Electron 本地存储已持久化，无需申请。

## 四、用户场景

- Web 用户：打开应用后，若浏览器支持则已自动申请持久化；设置页能看懂「当前数据受保护 / 可能被清理」。
- Safari 用户：至少知道数据可能被清理，不会误以为永久保存。
- QA：在支持 / 不支持 / 拒绝 / 抛错四类环境下验证不崩不阻断。

## 五、业务规则

- 申请只在 Web 端、且 `navigator.storage && navigator.storage.persist` 存在时执行；缺失则静默走「不支持」文案。
- 申请幂等：已 `persisted()` 为 true 时不重复请求；用户拒绝后本会话不再重复请求。
- 所有异常（persist 抛错 / 不可用）都降级为「不支持 / 未知」状态，不向上抛出、不阻塞应用启动。
- 状态文案人话，不出现 `IndexedDB` / `persisted` 等技术词作为主文案。
- 桌面端不执行本逻辑（或执行无副作用）。

## 六、NFRs

- **可回滚**：单文件级改动，`git revert` 单条回退。
- **零静默降级**：不支持 / 未授予都有明确可见文案。
- **性能**：不阻塞启动首屏；耗时读取放到初始化后异步。
- **兼容**：Web 与桌面；不改变现有存储键与数据结构。

## 七、AC

验证接缝：待 QA 确认（候选：storage 服务单测，mock `navigator.storage`；设置页挂载测试）

### 主路径

- **AC1**：Given 支持 `navigator.storage.persist` 的 Web 环境，When 初始化完成，Then 调用 `persist()` 一次；`persisted()` 为 true 时设置页显示「已持久保护」类文案。
- **AC2**：Given 已持久化环境再次启动，When 初始化，Then 不重复调用 `persist()`，直接读取状态显示「已持久保护」。

### 异常

- **AC3**：Given 不支持 `navigator.storage.persist`，When 初始化，Then 不报错不阻断，状态为「不支持」并显示对应提示文案。
- **AC4**：Given 用户拒绝 / 浏览器未授予（`persist()` 返回 false），When 初始化，Then 无错误、本会话不重复请求，状态为「未获持久保护」并提示可能被清理。

### 边界

- **AC5**：Given 桌面端（Electron），When 启动，Then 不执行 Web 端 persist 逻辑，设置页不显示 Web 专属文案。
- **AC6**：Given `navigator.storage.estimate` / `persisted` 抛错或不存在，When 读取状态，Then 降级为「未知 / 不支持」文案，不崩。

### 负向闭环

- **AC7**：Given 状态文案，When 走查，Then 不出现「永久保存 / 永不丢失」等夸大保证；不裸露 `IndexedDB` / `persisted` 等内部词。
- **AC8**：Given 既有设置页布局，When 文案改动，Then 不新增控件 / 布局、不破坏既有设置项样式与 token。

### 设计一致性

- **AC9**：Given 既有设置页，When 检查，Then 沿用 `nue-*` token、三态提示走既有文案风格；`uiux-designer` 不出 `design.md`（无新增控件），但 PM 走查须核对文案口径。

## 八、上线闭环

- **发布节奏**：MINOR（行为改动 + 文案；并入 v1.23.0）。
- **回滚**：`git revert` 单条回退。
- **台账 / 索引**：`.nao-fleet/task-idx.md` 本批一行 + `.nao-fleet/task-archive.md` 归档行。

## 九、变更治理

- **谁定**：PM 定范围 / AC；`arch-designer` 跳过（见 kickoff 角色链理由）。
- **怎么改**：AC / 范围变更须用户确认并追加 `kickoff.md` 变更记录。
- **ADR**：不需要 —— 理由：单点浏览器 API 接入，无架构取舍。

## 附：优先级（战略筛子 / MoSCoW / RICE / Kano）

- **战略筛子**：① 沿用先例（数据可靠性，P0 方向）通过；② 壁垒 1/5；③ 不做不致 3 个月内流失；数据丢失属低频高损 → **Should**；用户本轮确定 Must。
- **MoSCoW**：Must（用户已确认本批做）。
- **RICE**（指示性估算）：Reach = Web 用户全部 · Impact = 1 · Confidence = 80% · Effort = 0.5 人天 ⇒ (100 × 1 × 0.8) / 0.5 = **160**（相对值；指示性）。
- **Kano**：基本型（用户默认期待数据不被清）。