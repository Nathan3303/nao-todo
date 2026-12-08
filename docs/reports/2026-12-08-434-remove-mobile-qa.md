# T880 · `#434` 移除移动端（中间复验）· QA 报告

| 字段   | 内容                                                                                                                                  |
| :----- | :------------------------------------------------------------------------------------------------------------------------------------ |
| 任务   | T880（`#434` 删除 `apps/mobile` + `packages/presentation-react` 并清理引用面）                                                        |
| 角色   | qa（独立复验；⛔ 未改实现、⛔ 未合并 PR）                                                                                             |
| 分支   | `chore/2026-12-08-remove-mobile-426` · head `e8eecafe`（删除类提交，`#426` 改动尚未叠加）                                             |
| 基线   | `origin/main` = `1f3e8e3f`（`git fetch` 后核对；`origin/main ⊆ HEAD`）                                                                |
| PR     | #435（Draft，未合并）                                                                                                                 |
| 合同   | `docs/2026-12-08-remove-mobile-426/kickoff.md` · Issue `#434`「验收」四条                                                             |
| 变更面 | **121 文件**：删除 98（`apps/mobile` 12 · `presentation-react` 85 · `guard-mobile-imports.mjs` 1）· 修改 21 · 新增 2（立项卡 + 报告） |
| 结论   | **PASS**（放行继续叠 `#426`；4 项文档 / 行尾类缺陷已入册，**建议合并前修，不阻断功能门禁**）                                          |

---

## 1. 跑了什么命令（逐字）

```bash
# 0. 环境
git status --porcelain && git branch --show-current && git log --oneline -6
git rev-parse origin/main                     # 1f3e8e3f
git diff --stat origin/main..HEAD
git show --stat e8eecafe

# 1. 删除彻底性 / 残留
test ! -d apps/mobile && test ! -d packages/presentation-react && echo PASS
grep -rn "presentation-react\|apps/mobile" . \
  --exclude-dir=node_modules --exclude-dir=docs --exclude-dir=.codegraph \
  --exclude-dir=dist --exclude-dir=out --exclude-dir=.git --exclude-dir=.pi \
  --exclude-dir=.agents --exclude=CHANGELOG.md
grep -rn "guard:mobile-imports\|guard-mobile-imports" . （同排除口径）
grep -rn "mobileapp\|presentation-react" --include=package.json .
grep -rn "mobile" .github/workflows/ tsconfig*.json vite.config.ts

# 2. 豁免删除（5 处 SKIP_PATHS / guard-test-location / pomodoro 断言）
git diff origin/main..HEAD -- packages/shared apps/web packages/pomodoro scripts/guard-test-location.mjs
pnpm exec vp test --run  <5 个 SKIP_PATHS 测试文件 + pomodoro-records-mobile-layout.test.ts>
pnpm run guard:test-location
# 逐文件 it( 计数：旧 vs 新

# 3. 行尾基线（重点核对大 diff 来源）
git diff --numstat origin/main..HEAD -- scripts/electron-smoke/checks/task-01-subtask-inherit.mjs …
git diff -w --ignore-cr-at-eol origin/main..HEAD -- <同上 + scripts/guard-gate-pathspec.mjs>
for f in <全部 M 文件>; 比对 git show origin/main:$f 与工作副本的 CR 计数

# 4. 依赖自洽
sha256sum pnpm-lock.yaml > /tmp/t880-lock-before.txt
git status --porcelain > /tmp/t880-status-before.txt
pnpm install --frozen-lockfile
pnpm install
sha256sum pnpm-lock.yaml && diff …            # 与 before 逐字一致
pnpm ls -r --depth -1 | grep @nao-todo/

# 5. 文档一致性
git diff origin/main..HEAD -- AGENTS.md DESIGN.md .gitattributes
grep -n "mobile\|移动端\|presentation-react" AGENTS.md DESIGN.md README.md FEATURES.md
grep -n "^## " DESIGN.md
ls apps/web/src/themes/__tests__/safe-area.test.ts apps/web/src/themes/safe-area.css
grep -n "viewport-fit=cover" apps/web/index.html

# 6. 全范围门禁（串行独占）
pgrep -af vitest
pnpm exec vp check
pnpm exec vp test --run
pnpm run guard:kernel / guard:layer-boundaries / guard:ddd / guard:barrel-imports / guard:test-location / guard:gate-pathspec
test ! -d apps/mobile && test ! -d packages/presentation-react
pnpm exec vp run webapp build
pnpm run desktop:build
grep -rIl -e "presentation-react" -e "@nao-todo/mobileapp" apps/web/dist apps/desktop/out
```

---

## 2. 实测数字

### 2.1 删除彻底性

| 判据                                                                                                            | 实测                                                                                     |
| :-------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `test ! -d apps/mobile`                                                                                         | **PASS**（不存在）                                                                       |
| `test ! -d packages/presentation-react`                                                                         | **PASS**（不存在）                                                                       |
| 残留 `presentation-react\|apps/mobile`（排除 node_modules / docs / .codegraph / 构建产物 / CHANGELOG / 工具层） | **14 行 / 5 文件**（逐条见 §2.5；其中**只剩 1 条**是 RD 报的源码注释，其余为文档陈旧项） |
| `@nao-todo/mobileapp` / `presentation-react` 出现在任何 `package.json`                                          | **0**                                                                                    |
| `.github/workflows/**`（含 release）出现 `mobile`                                                               | **0**                                                                                    |
| 根 `tsconfig*.json` / `vite.config.ts` 出现 `mobile`                                                            | **0**                                                                                    |
| workspace 包                                                                                                    | **13 个** `@nao-todo/*`（无 `mobileapp` / `presentation-react`）                         |

### 2.2 豁免删除没有偷偷放宽判据

| 判据                              | 实测                                                                                                                                                              |
| :-------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5 处 `SKIP_PATHS`                 | 均从 `['apps/mobile','packages/presentation-react']` 改为 **`[]`**；`isSkippedPath` 逻辑**保留**（读空数组 ⇒ 恒 false）＝**没有新增跳过逻辑**，不是「换一刀兜住」 |
| 被跳过路径现在是否存在            | 两目录**已不存在** ⇒ 扫描面**未实际变小**（原豁免对象消失，谈不上「扫描面变大」；如出现同名目录，`SKIP_PATHS` 为空 ⇒ 会被正常扫描）                               |
| 5 个 SKIP_PATHS 文件的用例数      | `auth-seam-scan` 9→**9** · `t596` 5→**5** · `t603-def123` 5→**5** · `t603-def113` 3→**3** · `t608` 4→**4**（**零减少**）                                          |
| pomodoro 的「不得引移动端包」断言 | **只删该 1 条**（23→22），并在原处留注释说明「对象已删除，随红线退场」；余 22 条不变                                                                              |
| 独立复跑 6 文件                   | **6 文件 / 61 例 / 红 0**                                                                                                                                         |
| `guard-test-location`             | `MOBILE_EXEMPT` 删除 + `checked/found` 合一 ⇒ **506 个受检测试文件**均位于 `__tests__/`，rc=0（与 PM 预期 506 一致）                                              |

### 2.3 守卫退场无孤儿

| 判据                                           | 实测                                                                                                                                  |
| :--------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/guard-mobile-imports.mjs`             | 已删除                                                                                                                                |
| `package.json` 的 `guard:mobile-imports` 脚本  | 已删除（`mobileapp` 过滤脚本同删）                                                                                                    |
| `.github/workflows/ci.yml` `check` 接线        | 已删该行（step 名同步去掉 "mobile red line"）                                                                                         |
| `guard-layer-boundaries.mjs`                   | `MOBILE_REDLINE_ROOTS` + 头注释第五节已删（判定口径未放宽：`ZERO_TOLERANCE_ROOTS` / `DOMAIN_FORBIDDEN` / `FORBIDDEN_PREFIX` 未变）    |
| `.gitattributes`                               | 不再指 `apps/mobile`（改注释；**规则本身未变**：`* -text` + `/AGENTS.md text eol=lf`）                                                |
| 非 docs 非工具层的 `guard:mobile-imports` 残留 | **3 行**：`FEATURES.md:214`（陈旧，见 D2）· `CHANGELOG.md:573`（历史发布记录，PM 已排除）· `AGENTS.md:137`（**有意**写「已退场」，✓） |

### 2.4 依赖自洽 + 双构建

| 判据                             | 实测                                                                                                      |
| :------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` | rc=0，`Scope: all 14 workspace projects` / `Already up to date`                                           |
| `pnpm install`（幂等）           | rc=0，`Done in 586ms`；**lockfile sha256 前后一致**（`0cf97dac…6433`）；`git status --porcelain` 前后均空 |
| `webapp build`                   | rc=0                                                                                                      |
| `desktop:build`                  | rc=0（20.51s）+ `[guard:dist-comments] 117 产物 / 9 条注释，无中文注释、无内部编号`                       |
| 产物残留                         | `apps/web/dist` + `apps/desktop/out` grep `presentation-react` / `@nao-todo/mobileapp` = **0 文件**       |

### 2.5 文档一致性

| 文件                                     | 判定                                                                                                                 |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md` §8（产品界面原则）           | ✓ 改为「移动端已下线…目录不存在硬断言」                                                                              |
| `AGENTS.md`「全范围门禁」⑤               | ✓ 改为 `test ! -d apps/mobile && test ! -d packages/presentation-react`（替代原「红线 0 行」）                       |
| `AGENTS.md` 守卫清单                     | ✓ 已删 `guard:mobile-imports`；`guard:test-location` 描述改为「排除构建产物」                                        |
| `AGENTS.md` 项目红线                     | ✓ 改为「移动端已下线 / ⛔ 不得新建」+ 历史教训保留                                                                   |
| `AGENTS.md` §9（视口与安全区）           | ❌ **语义回退**：把**仍对 Web 生效**的视口条款标为「历史条款，随移动端下线失效」，与 `DESIGN.md` §4/§6 矛盾 → **D3** |
| `AGENTS.md:167`（模拟 Windows 验证步骤） | ❌ 仍要求「`apps/mobile/AGENTS.md` = 25」这个**已删除文件**的 CR 计数 → 步骤不可执行 → **D4**                        |
| `DESIGN.md` checklist                    | ⚠️ 末行已加「移动端已下线…不得重现」✓；但同句仍要求「未破 §4 两条红线」，而 AGENTS §9 已宣布 §4 失效 → 矛盾归 D3     |
| `DESIGN.md` 无 `§9`                      | ❌ AGENTS §9 新增指针写「原规则见 `DESIGN.md` §4 / §9」，而 DESIGN 只有 §1–§6 → 悬空指针 → **D4**                    |
| `.gitattributes` 注释                    | ✓ 与现状一致（根限定规则保留 + 说明已删除）                                                                          |
| `README.md` / `FEATURES.md`              | ❌ 仍把移动端写成**存在**（见 D2）                                                                                   |

§4 仍对 Web 生效的直接证据：`apps/web/src/themes/safe-area.css`、`apps/web/src/themes/__tests__/safe-area.test.ts`、`apps/web/index.html`（`viewport-fit=cover`）均仍在且属 Web 面。

### 2.6 全范围门禁（串行独占，跑前 `pgrep -af vitest` = 空）

| 门禁                                                                                 | 实测                                                                                                   | rc  |
| :----------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- | :-: |
| `pnpm exec vp check`                                                                 | **0 error** / 39 warnings（原 64，随删除减少）/ **1636 文件**（原 1708，−72）                          |  0  |
| `pnpm exec vp test --run`（全仓）                                                    | **506 文件**（505 passed · 1 skipped）· **4185 例**（4179 passed · 6 skipped）· **红 0** · 361.37s     |  0  |
| `guard:kernel`                                                                       | 8 文件 / 236 行 / 19 导出                                                                              |  0  |
| `guard:layer-boundaries`                                                             | **files 12（扫描 291）· assembly 12（web 9 / desktop 3）· type 0 · runtime 0**；基线 `origin/main` 0→0 |  0  |
| `guard:ddd` / `guard:barrel-imports` / `guard:test-location` / `guard:gate-pathspec` | ddd OK · barrel **1636 文件 / 1840 条 / 2579 命名** · test-location **506** · gate-pathspec OK         |  0  |
| 移动端下线断言                                                                       | **PASS**（两目录不存在）                                                                               |  —  |
| 移动端红线（旧口径）                                                                 | 已无意义（目录不存在）；`git status --porcelain` 空                                                    |  —  |
| `webapp build` / `desktop:build`                                                     | rc=0 / rc=0（见 2.4）                                                                                  |  0  |

**计数勾稽**：全仓 513 文件 / 4237 例（T874 基线）→ 本 head **506 / 4185**＝ −7 文件、−52 例。逐项对上：删除 8 个测试文件（`presentation-react` 8 个，`it(` 合计 **56**）× 新增 1 个测试文件（T875/876 的 `collect-module-usages.test.ts`，+2 例）− pomodoro 删 1 条断言：`513 − 8 + 1 = 506` ✓；例数 `4237 − 56 + 5 − 1 = 4185` ✓。

---

## 3. 缺陷（编号 / 严重度 / 判据 / 复现）

### D1 · **P2** · 行尾基线被打穿（3 个文件 CRLF → LF，纯格式化 churn 3387 行）

- **判据**：`AGENTS.md`「行尾（EOL）约定」要求「**保持既有 CRLF 基线零改动**」；`.editorconfig` 全局 `end_of_line = crlf`。本提交把 3 个 `.mjs` 整体转成 LF ⇒ `git diff` 出现整文件改行，`git blame` / 归因失效（正是本次「先单独过一遍便于归因」要避免的）。
- **复现**：
    ```bash
    for f in scripts/electron-smoke/checks/task-01-subtask-inherit.mjs \
             scripts/electron-smoke/checks/task-02-subtask-row-layout.mjs \
             scripts/guard-gate-pathspec.mjs; do
      echo "$f CR: $(git show origin/main:$f | tr -cd '\r' | wc -c) → $(tr -cd '\r' < $f | wc -c)"
    done
    # 1367 → 0 / 1891 → 0 / 129 → 0
    git diff -w --ignore-cr-at-eol origin/main..HEAD -- <上三文件>   # 实质改动 = 各 1 处注释
    ```
- **影响**：`vp check` **不拦**（已实测本 head `vp check` rc=0）⇒ 无声漂移；3354 行（两个 smoke 文件）纯噪声。
- **建议**：`git checkout origin/main -- <3 文件>` 后仅重放 1 行注释改动；改完再跑一次 `vp check` / 相关冒烟脚本（内容语义未变，功能无影响）。

### D2 · **P2** · 用户面文档仍把移动端写成「存在」

- **判据**：`#434`「验收」要求残留只剩「明确登记的文档/归档指针」；README/FEATURES 是**当前状态**文档（非 `docs/` 历史归档），写「存在」会误导后续使用者 / 验收。
- **复现（逐条）**：
    - `README.md:11`「**移动客户端**（`apps/mobile`，`pnpm mobileapp dev`）… 属红线面」
    - `README.md:59`、`README.md:81` 目录树里 `presentation-react/`（两处）
    - `FEATURES.md:5` 平台标记 `[移动] apps/mobile`
    - `FEATURES.md:15`「移动端 `[移动]`：`apps/mobile` 能构建…版本 0.0.1」
    - `FEATURES.md:202`「## 16. 移动端（`apps/mobile`，只读盘点）」
    - `FEATURES.md:214`「质量守卫（**六条**）… 移动端红线 `guard:mobile-imports`」（该守卫已退场 + 条数与「已退场」表述互斥）
    - `FEATURES.md:231/232`「移动端无快捷键体系 / 功能子集、版本 0.0.1」
    - `FEATURES.md:238`「三端表述 + `apps/mobile` 入目录树」（自我引用已失效）
- **建议**：本 PR 内顺手改（纯文档，成本低）。

### D3 · **P2** · `AGENTS.md` §9 把**仍对 Web 生效**的视口条款判为「失效」，与 `DESIGN.md` §4/§6 自相矛盾

- **判据**：`DESIGN.md §4` 的约束对象是 `apps/web/index.html` / `apps/web/src/themes/safe-area.css` / `.nue-html`（**Web 外壳**），与移动端 App 无关；且 `safe-area.test.ts` 仍在跑。AGENTS §9 写「历史条款，随移动端下线失效，⛔ 不再对 Web / 桌面新增约束」⇒ 治理文档一边废止、一边（DESIGN §6 checklist + `guard:contrast` 同类门禁）仍在强制。
- **复现**：`sed -n 31,39p DESIGN.md`；`sed -n 81,82p AGENTS.md`；`pnpm exec vp test --run apps/web/src/themes/__tests__/safe-area.test.ts`（绿，说明约束仍在生效）。
- **建议**：§9 改回「视口不变量**仍对 Web 生效**，与移动端 App 下线无关」；或若确要废止，须同步改 DESIGN §4/§6 与源级守卫（后者不应在本澄清批次做）。

### D4 · **P3** · 两处文档指针/步骤失效

- `AGENTS.md:167`「关键文件 CR 计数正确（根 `AGENTS.md` = 0、`apps/mobile/AGENTS.md` = 25、docs 仍 CRLF）」——该文件已删除 ⇒ 步骤不可能通过。
- `AGENTS.md:82`「原规则见 `DESIGN.md` §4 / §9」——`DESIGN.md` **无 §9**（只有 §1–§6）。
- 另 `pnpm-workspace.yaml:21/30` 两条 override 注释仍以 `@lynx-js/web-elements`（移动端依赖）为理由；实测 `pnpm-lock.yaml` 已无 `@lynx-js`（0 处），`dompurify@^3.4.12` / `markdown-it@^14.3.0` 两条 override 已无匹配包（lockfile 只在 `overrides:` 段留键）⇒ **注释陈旧、条目惰性**。建议后续清理（非本批必须；`guard:audit` rc 未见异常）。

---

## 4. 未覆盖项与理由

| 未覆盖                        | 理由                                                                                                                                                    |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 视觉 / UI 验收                | 删除后 Web/Desktop 界面零变化（本批无 UI 改动）；desktop 可运行包（`electron-builder --dir`）未做，与既往口径一致（仅编译 + 产物注释守卫）。            |
| 历史 `docs/` 中移动端引用重写 | kickoff 明确「历史归档指针不改写」；实测 92 行命中全部在 `docs/`（ADR/PRD/报告）与 `CHANGELOG.md`，属事实记录。                                         |
| 「模拟 Windows」EOL 验证      | 本次 `.gitattributes` **规则未变**（仅注释），无需重跑；但 D1 的 3 个 LF 文件在 fresh clone 下同样是 LF（`* -text` 不做转换），故不构成新的跨平台漂移。 |
| `#426` 条目 3/5/6             | 本 head 尚未叠加（PM 计划先单独验删除面），不在本次范围。                                                                                               |

---

## 5. 收口结论

- **PASS**：删除彻底（两目录不存在、引用面清零到「1 条登记注释」）、豁免删除**没有放宽判据**（6 文件 / 61 例 / 0 红、用例数零减少）、守卫退场无孤儿、依赖/lockfile 自洽、双构建 rc=0、全范围门禁 10 项全绿。
- **准入条件（建议合并前修，不阻断继续叠 `#426`）**：D1（EOL 3 文件）· D2（README/FEATURES）· D3（AGENTS §9 与 DESIGN §4 矛盾）· D4（两处指针 + overrides 陈旧注释）。
- 归因价值保留：本 head 的删除提交是**可 revert** 的单一提交，未与 `#426` 实现混合。