# 开工确认卡 · T883（cleanup-def167）

| 字段           | 内容                                                                                                                                                                                                                                                                          |
| :------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 任务号         | T883（Issue [#436](https://github.com/Nathan3303/nao-todo/issues/436)）                                                                                                                                                                                                       |
| 目标（一句话） | 清掉 DEF-167 的 vite-plus / oxlint React 规则 warning（当前 ~39 条）+ 收尾 434/426 遗留的文档与台账（FEATURES 基线追平 v1.22.4 · DESIGN §4 标题 · tasks-state 矛盾行）+ 待提交文档与 `.nao-fleet/` 入库；成功标准 = `pnpm exec vp check` 0 error / 0 warning 且文档与台账自洽 |
| 角色链         | `pm` → `rd-infra` → `qa`（chore，无业务行为变更）<br>1. **`pm`**：定范围 / 验收口径 / 把关<br>2. **`rd-infra`**：修 lint warning（web/presentation 侧）+ 文档清账提交 + `.nao-fleet/` 格式修正<br>3. **`qa`**：独立跑 check / 守卫 / 文档核对并出 `qa-verify.md`              |
| AC 指针        | 不适用（`chore` 无 `prd.md`）；验收口径见「门禁」                                                                                                                                                                                                                             |
| 门禁           | `pnpm exec vp check` rc=0 且 **0 error / 0 warning** · 全仓 `vp test --run` 归 QA · `pnpm run guard:ddd` 等守卫 rc=0 · 文档核对项见「任务范围」（由 QA 逐条核）                                                                                                               |
| 红线           | 不改业务行为 · 不改测试断言以绕过 warning · ⛔ 不得整类关闭 react 规则 / 全局 ignore（真修；确需窄口径豁免须先报 PM）· 文档改动只走本任务分支路径级提交                                                                                                                       |
| 待澄清 / 待拍  | **已拍**：2026-12-28 用户选「DEF-167 清零 warning」；**待拍**：无                                                                                                                                                                                                             |
| 设计类         | 不适用：无界面变更                                                                                                                                                                                                                                                            |
| 发布节奏       | PATCH（无用户可见行为变化；并入下一版）                                                                                                                                                                                                                                       |
| 用户确认结论   | **2026-12-28 用户「同意开工」**（先 ask-me 确认范围：全做 A+B+C+Z · DEF-167 清零 · 串行；随后回「同意开工」确认本卡）                                                                                                                                                         |

## 任务范围（验收核对项）

1. DEF-167 清零：`vp check` 的 React 规则 warning 归零（改 web / presentation 侧代码，不改语义）。
2. 待提交文档入库：`.gitignore` · `AGENTS.md` · `docs/tasks-state.md` · `docs/tasks-archive.md` · `README.md`（域名已改）+ 未跟踪 `.nao-fleet/`（含 `product.md` 等）。
3. `.nao-fleet/` 6 个文件的格式经 `vp check --fix` 修正（当前 `vp check` 因它们报 formatting issues）。
4. `docs/tasks-state.md` 矛盾行修正：434/426 段「待验收 / T882 进行中」与「已合并」冲突；过期开放 Issue 清单；`DEF-167` 条数 64 vs 39。
5. `DESIGN.md §4` 标题：「移动端视口与安全区不变量」→ 反映实为 Web 移动浏览器视口约束。
6. `FEATURES.md` 头部基线版本 v1.21.0 → v1.22.4（只改头部版本 / hash 行；内容漂移只报 PM，不擅自扩写）。

## 变更记录（字段改动只追加，不改原文）

- 2026-12-28 · 记录用户「同意开工」；设计类一问未答 ⇒ 按默认「先灰模」· 用户确认