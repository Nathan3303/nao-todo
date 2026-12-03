# ADR：任务仓储 list 的索引下推与惰性解密

- 状态：提议
- 更新：2026-12-03
- Owner：arch-designer
- 指针：Issue #376 · docs/reports/376-arch-review.md · packages/infrastructure/src/persistence-local/repos/task-repo-impl.ts

## 背景

- `LocalTaskRepoImpl.list()` 先 `where('userId').toArray()` 整表取回，再逐行解密/构造实体、内存排序、最后切片 ⇒ `limit` 不影响读取量。
- main `074db0b8` 实测 5 万行：`limit=100` 中位 753ms（与 #373 的 758ms 同量级）；读取记录 687ms、解密+实体 49ms、排序 26ms。
- 默认组合（未删 / 未归档 / 未放弃 / 顶层）没有可用索引；null/undefined 不是 IndexedDB 有效键，含空戳的记录不进复合索引。

## 决策

- 仓储契约与 `pagination` 语义不变；`list()` 改为「选驱动索引取候选 → 记录层明文过滤 → 计数 → 排序 → 只对页内行解密并构造实体」。
- 新增 1 个复合索引 `[userId+parentTaskId+deletedAt+archivedAt+givenUpAt]`；Dexie 升 v6，同一升级事务内先把 4 个索引字段归一为 `''`（`parentTaskId` / `deletedAt` / `archivedAt` 取 null/undefined；`givenUpAt` 另含非法日期），再依赖索引。
- 查询按驱动索引路由（projectId / parentTaskId / state / starMarkAt / deletedAt 等）；内容过滤或非 `id` 排序退回 `userId` 全候选扫描，仍只解密页内实体。
- 读边界把归一后的 `''` 还原为 null（`givenUpAt` 现未归一，需补），保持实体与同步三态形状不变。

## 理由

1. 业务：`all`（所有任务）与搜索根扫描是默认落点，必须让 `limit` 真正生效。
2. 成熟度：IndexedDB 复合索引等值查询 + 等值前缀下按主键序迭代是标准能力，无新依赖。
3. 团队：改动集中在一个仓储、一处 converter、一次迁移；既有用例可作语义回归。
4. 成本：原型实测 `all` limit=100 = 310ms（基线 753ms，2.4×），项目视图 33ms；无需改契约。

## 对照过的备选模式

1. **维持现状** —— 适用：数据量小；代价：5 万条每次约 0.75s；不采纳。
2. **仅惰性解密 / 实体后置（无迁移）** —— 适用：解密是真瓶颈；代价：实测只省约 49ms（687ms 在整表读取）；不采纳为唯一方案，作为本方案的必要组成。
3. **仅索引路由、复用既有单字段索引（无迁移）** —— 适用：查询都带高选择性单条件；代价：`all` / 搜索根仍约 650–700ms；不采纳为唯一方案，作为本方案的组成。
4. **复合索引矩阵 / 物化计数字段** —— 适用：多轴查询都需 O(page)；代价：写放大、派生字段漂移、回滚更难；不采纳（只建 1 个覆盖默认组合的索引）。
5. **改契约（total 异步 / 可选，或改游标接口）** —— 适用：可改全部调用方；代价：破坏既有分页语义；不采纳。

## 后果与风险

- 正向：默认组合 limit=100 从 753ms 降至约 310ms（CI 口径）；项目视图 33ms、垃圾桶 30ms、子树随子任务数；默认组合路径下解密与实体构造次数 = 返回行数。
- 风险：归一改变记录层 null→`''`（读语义等价，pull 路径本就存在）；漏归一 ⇒ 该行不进索引 ⇒ 列表不可见。缓解：唯一写入口 `taskEntityToRecord` 归一 + 源级守卫 + 迁移后「全行均在索引内」对账。
- 回滚：Dexie 4 对高版本库静默适配（既有 `t697-ac5` 实测先例）；旧代码视 `''` 为 absent，可读。若回滚期旧代码写入 null，再升级不会重跑 v6 归一 ⇒ 需 bump 新版本重跑归一（写进回滚手册）。

### 实现偏离（T811 落地时登记）

1. **AC10：比较层无需改动** —— `sync-compare.valuesEqual` / `sync-normalize.sameSyncValue` 现状已把空值哨兵（`null` ≡ `undefined` ≡ `''` ≡ `[]`）先归一再比较 ⇒ 本批**不改比较层**；以 `t811-ac10-no-fake-conflict` 的判等原语 + push 伪 stale + pull 回写用例锁定。
2. **写入归一落点**：实体 → 记录的归一仍唯一在 `taskEntityToRecord`；但两条既有「记录行重写」路径（单任务脱归档、清单归档/恢复级联）不经实体往返，改为直接写 `archivedAt: ''`（原 `null`）——由源级守卫 `t811-ac8-write-guard` 确保这些文件不再出现裸 `null` 索引字段。
3. **冲突记账「删除中」判据**：`conflict-journal` 原用 `deletedAt !== null` 判未删，v6 记录层未删 = `''` ⇒ 改为 `!isAbsentStamp(deletedAt)`（与 `persistence-local/utils` 同族口径）；否则「保留服务端」会被误判为删除中而拒绝写回。
4. **既有用例更新**：记录层 `null → ''` 使少数断言旧记录形状的既有用例按新不变量更新（实体层 / 同步边界仍为 `null`，契约不变）；`t697-ac5` 同步更新到当前版本（v6）。

### 实现偏离（T813 返工登记）

5. **分页游标快路径的窗口上限 `PAGED_WINDOW_MAX = 20_000`（行）** —— 复合索引 `count()` + `offset/limit` 只在窗口（`offset + limit`）不超过 2 万行时使用；超过则「整候选一次读（`where('userId')`）+ 长度算 total」，避免「先 `count()` 再全读」双付。数字来源 = CI 口径（fake-indexeddb 6.2.5）实测：`count()` 遍历 4.6 万复合索引键 ≈259ms（5.6µs/键）、复合索引 `.toArray()` ≈16.5µs/行、`userId` 索引 ≈11.5µs/行 ⇒ 交叉点 ≈ (576−259)/16.5µs ≈ 1.9 万行。⚠️ 真实浏览器的 `count()` 是原生实现（远低于此），阈值**偏保守**（只会在更大窗口走整读，不影响正确性 / id 序 / total 口径）；浏览器侧若实测到反例，只调该常量。分支选择由用例锁定（小窗口须 `count()=1` 且 materialize = 页大小；大窗口须 `count()=0` 且整读一次）。
6. **区间索引形态的主键序复原** —— `deletedAt` / `starMarkAt` / `givenUpAt` 走 `above('')` 时按**索引键序**迭代，与历史 `where('userId')` 整表扫描的**主键升序**不一致；`sort` 为空时显式按主键升序复原（垃圾桶 / 星标形态各有顺序断言用例）。
7. **AC8 源级守卫的作用域与唯一豁免** —— 判据从「字面量」改为「**值表达式**」（三元分支 / 变量中转 / `目标.field = ...` 赋值），但作用域限定为「**进入 `tasks` 写入的表达式**」（tasks 写入调用的实参 + 被传入变量的声明值 + 该变量的字段赋值）：同文件另有 `projects` 等表的写入，字段名相同且 `null` 在那些表合法，整文件扫描会误报。唯一豁免 = **领域实体变量**（按 `*Entity` 类型注解 / 初值来自 `*RecordToEntity(...)`、`new *Entity(...)` / `*Entity` 命名约定判定），因为实体层 `null` 合法、落库前由 `taskEntityToRecord` 归一；`taskEntityToRecord` **函数体内零豁免**（否则守卫自证循环）。

## 限制与已知边界

- 不享受收益：`name` / `description` 内容过滤与内容排序（total 必须逐行判定内容）；`limit=50000` 显式全量（允许仍约 0.75s）。
- 复合索引只覆盖默认组合；其余组合走既有单字段索引 + 残差过滤，收益按选择性而定（如 state 视图约 350ms）。
- 实测解密成本是下界：当前构建 `encrypt` 为 `plain:` 直通（历史密文仍可真解密），方案对历史密文同样成立（只解页内行）。
- 只动 `tasks`；其余同构仓储另立单（清单见报告「必答清单」第 8 条）。

## 相关指针

- docs/reports/376-arch-review.md（必答清单 / 分形态判据 / 变异映射 / 同构清单）
- packages/infrastructure/src/persistence-local/db/local-database.ts · converters/task.ts · 346-audit-log-final-verify.md（降级实测先例）

## 参考来源

- [MDN：IndexedDB key](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology) · 访问 2026-12-03 · 有效键为 string/number/Date/Array 等，null 与 undefined 不是键。
- [Dexie：Version.stores()](<https://dexie.org/docs/Version/Version.stores()>) · 访问 2026-12-03 · 复合索引写作 `[a+b]`；null/undefined 不可索引（该记录不出现在索引中）。
- [Dexie：Version.upgrade()](<https://dexie.org/docs/Version/Version.upgrade()>) · 访问 2026-12-03 · 升级回调接在 `.stores()` 之后，用 upgrade 事务内的 collection.modify 迁移数据。