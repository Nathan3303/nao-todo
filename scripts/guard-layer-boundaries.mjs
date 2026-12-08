#!/usr/bin/env node
/**
 * 层边界守卫（DDD 收敛 P0 · Issue #421 · PRD AC1 / AC2 / AC5 / AC9）
 *
 * ⚠️ 口径即契约：改动下列任何一条 = 改基线（须在 PR 描述写清 + `qa` 复跑），不得只为「转绿」放宽。
 *
 * 一、扫描口径（写死，不自动扩根）
 *  1. roots = `apps/web/src`、`apps/desktop/src/renderer/src`（golden 的计数只来自这两个根）；
 *  2. 文件类型 = `.ts / .tsx / .mts / .cts / .js / .mjs / .vue`；
 *  3. 排除 = `__tests__/`、`*.test.ts`、`dist|out|build|coverage`；`*.d.ts` **当前不计**（写死，值为 0）；
 *  4. 命中 = 说明符**以 `@nao-todo/infrastructure` 开头**（含根桶与 `/src/*` 全部子路径）；
 *  5. **AST 取说明符**（Issue #432）：用 TS Compiler API 解析原文（`scripts/lib/collect-module-usages.mjs`），
 *     注释 / 字符串 / 正则/除号三义歧义不再存在。解析诊断 ⇒ **fail-closed 红**（文件:行 + 摘要），
 *     ⛔ 不得静默返回空集；`.vue` 取 `<script>` / `<script setup>` 块后解析。
 *
 * 二、分类器（唯一脆弱点，夹具在 `packages/shared/__tests__/guard-layer-boundaries.test.ts`）
 *  - `import type { … }`（含多行）· `export type { … }` · 行内 `import { type A, type B }` ⇒ **type**；
 *  - 混合 `import { f, type A }` / 默认导入 / 命名空间导入 / 再导出值 ⇒ **runtime**（fail-closed）；
 *  - 副作用 `import 'x'` / 动态 `import('x')` / `require('x')` / `import x = require('x')` ⇒ **runtime**。
 *
 * 三、白名单语义
 *  - `assembly`（`scripts/layer-boundaries.json`）= **文件模式**白名单：允许当前不存在的模式
 *    （`ports/**` 是 P1 才建的目录）⇒ 「命中集 ⊆ assembly」，**不要求每条模式都有命中**；
 *  - `legacy` = 存量条目 `(file, specifier, kind)`：**只减不增**，每条必须当前命中（失效即红）；
 *  - `kind = type` 登记但不判红；AC 只引用 `runtime` 分项。
 *
 * 四、六道校验（任一 FAIL ⇒ exit 1）
 *  1. 新增越界：assembly 之外的运行时引用（既不在 assembly、也不在 legacy）即红；
 *     1b. **模块集合双向相等**（M1）：条目的 `modules` 必须与实况**完全相同** —— 同文件换模块
 *         （未登记 ⇒ 红）或新增模块（多出 ⇒ 红）都算基线失真；只按 `file` 取条目会被两者绕过。
 *  2. 失效即红：legacy 条目在当前代码已无命中（或 kind 已变）⇒ 红，须删/改条目；
 *  3. 与 **base ref**（`LAYER_BOUNDARIES_BASE_REF`；CI：PR 事件取 `origin/<base_ref>`、push 事件取
 *     `github.event.before`）上的基线比**条目集合**（键 = `file::kind`）—— 新增即红、删除天然允许
 *     （M2：只比数量会被「删旧 + 增新」换位绕过）。⚠️ ⛔ 不用 `HEAD`：CI 里 HEAD = 被测提交自身，
 *     同提交带「代码 + 条目」会恒绿（M3）。**取不到 base ref ⇒ fail-closed 红**（不许退回跳过）；
 *     base **无该路径** = 基线首建特例 ⇒ 允许建立，但须与 JSON 声明基线数一致并打印 note；
 *     base **有该文件但 JSON 损坏** ⇒ fail-closed 红（不得当成首建，否则损坏基线会被静默绕过）。
 *     3b. **assembly 模式清单**相对 base 只许减（新增装配口即红、删除允许）。`matched`（当前命中数）
 *         由守卫自算 ⇒ **不落盘、不参与判定**（只 note 打印），否则 P1 建 `ports/**` 会莫名红。
 *  4. 同一 `(file, specifier)` 不得同时出现在 `assembly` 与 `legacy`；
 *  5. `components/**` 不得 import `assembly` 清单中的文件（防门面退化成第二个装配入口）；
 *  6. 扫到 0 个源文件 ⇒ 判失败（防根路径写错恒绿，同 `guard:gate-pathspec` 教训）。
 *
 * 五、额外面（不走白名单，零容忍）
 *  - `packages/presentation` / `packages/presentation-identity`：禁引 `@nao-todo/infrastructure`（类型与值都算）；
 *  - `packages/domain-*`：禁引 `@nao-todo/infrastructure` / `@nao-todo/presentation`（含子路径，类型与值都算 · AC5）；
 *
 * 七、domain→shared 深路径白名单（`domainSharedDeep` · #426 条目 6）
 *  - 扫 `packages/domain-*` 下 `src/`（排除 `__tests__`）的 `@nao-todo/shared/` 深路径；
 *    只允许 `scripts/layer-boundaries.json.domainSharedDeep.entries` 登记的 `(file, specifier)` 对
 *    —— 新增即红 / 失效即红 / 同一项重复登记即红 / 相对 base 只减不增（基线首建例外）。
 *
 * 六、行号口径：一律取**说明符所在行**（`from` 那行）；`.vue` 按 `<script>` 块偏移换成文件真实行号。
 *
 * 用法：`pnpm run guard:layer-boundaries`（CI `check` 作业同权）；退出码 0 通过 / 1 违规 / 2 用法错误。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { collectModuleUsages, ModuleParseError } from './lib/collect-module-usages.mjs'

/** AST 解析入口（Issue #432 第 1 步）；此处再导出供夹具使用 */
export { collectModuleUsages }

/** 仓库根（本文件位于 `<root>/scripts/`） */
export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))

/** 扫描根（写死；golden 计数只来自这两个根） */
export const SCAN_ROOTS = ['apps/web/src', 'apps/desktop/src/renderer/src']
/** 根 → 端标签（输出分项用） */
export const ROOT_LABELS = [
    { root: 'apps/web/src', label: 'web' },
    { root: 'apps/desktop/src/renderer/src', label: 'desktop' }
]
/** 额外面（零容忍，不走白名单） */
export const ZERO_TOLERANCE_ROOTS = ['packages/presentation', 'packages/presentation-identity']
/** 领域层前缀 + 其禁用说明符（类型与值都算 · AC5） */
export const DOMAIN_PREFIX = 'packages/domain-'
export const DOMAIN_FORBIDDEN = ['@nao-todo/infrastructure', '@nao-todo/presentation']
export const SOURCE_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.vue']
const IGNORE_DIRS = new Set([
    'node_modules',
    'dist',
    'out',
    'build',
    'coverage',
    '.git',
    '.vite-hooks'
])
/** *.d.ts 当前不计（写死；改口径 = 改基线） */
export const DTS_INCLUDED = 0
export const FORBIDDEN_PREFIX = '@nao-todo/infrastructure'
export const CONFIG_PATH = 'scripts/layer-boundaries.json'

/**
 * 读取并收集模块说明符；解析失败 ⇒ **fail-closed**
 * @description ⛔ 不得因解析失败静默返回空集（空集 = 恒绿）。诊断已含 文件:行 + 摘要，
 *              直接进违规列表；调用方拿到 `null` 后跳过本文件其余判定。
 *              **含 `${…}` 插值的动态说明符 ⇒ 直接违规**（fail-closed：无法静态校验，
 *              不看目标前缀；与 `#426` G2 同口径），静态说明符才进入后续判定。
 * @param {string} source
 * @param {string} file
 * @param {string[]} violations
 * @returns {{ specifier: string, kind: 'type' | 'runtime', line: number, interpolated: boolean }[] | null}
 */
const collectUsagesOrReport = (source, file, violations) => {
    try {
        const usages = collectModuleUsages(source, { fileName: file })
        /** @type {typeof usages} */
        const staticUsages = []
        for (const usage of usages) {
            if (usage.interpolated) {
                violations.push(
                    `动态说明符无法静态校验（fail-closed）：${file}:${usage.line} → \`${usage.specifier}\``
                )
                continue
            }
            staticUsages.push(usage)
        }
        return staticUsages
    } catch (error) {
        if (error instanceof ModuleParseError) {
            violations.push(error.message)
        } else {
            violations.push(`解析失败：${file}：${String(error?.message ?? error)}`)
        }
        return null
    }
}

/**
 * 文件是否命中 assembly 模式（`dir/**` 为前缀匹配，其余为精确匹配）
 * @param {string} file 仓库相对路径
 * @param {{ file: string }[]} patterns
 */
export const isAssemblyFile = (file, patterns) =>
    patterns.some((pattern) =>
        pattern.file.endsWith('/**')
            ? file.startsWith(pattern.file.slice(0, -2))
            : file === pattern.file
    )

/** 端标签（`apps/web/src/**` → web） */
const labelOf = (file) =>
    file.startsWith('apps/web/src/')
        ? 'web'
        : file.startsWith('apps/desktop/src/renderer/src/')
          ? 'desktop'
          : 'other'

/**
 * 递归收集源文件（仓库相对路径）
 * @param {string} root 仓库根
 * @param {string} rel 仓库相对扫描根
 */
const walkSources = (root, rel) => {
    /** @type {string[]} */
    const files = []
    const visit = (dirAbs, dirRel) => {
        for (const entry of readdirSync(dirAbs)) {
            if (IGNORE_DIRS.has(entry)) continue
            const abs = join(dirAbs, entry)
            const childRel = `${dirRel}/${entry}`
            if (statSync(abs).isDirectory()) {
                if (entry === '__tests__') continue
                visit(abs, childRel)
                continue
            }
            if (!SOURCE_EXTS.some((ext) => entry.endsWith(ext))) continue
            if (entry.endsWith('.test.ts') || entry.endsWith('.d.ts')) continue
            files.push(childRel)
        }
    }
    const abs = join(root, rel)
    if (!existsSync(abs)) return files
    visit(abs, rel)
    return files
}

/**
 * 解析一条 import 说明符到仓库相对路径候选（用于「components 不得引 assembly」校验）
 * @param {string} fromFile 仓库相对路径
 * @param {string} specifier
 * @returns {string[]} 候选路径（含补全的扩展名与 /index）
 */
export const resolveSpecifierCandidates = (fromFile, specifier) => {
    /** @type {string[]} */
    const bases = []
    if (specifier.startsWith('@/')) {
        const aliasRoot = fromFile.startsWith('apps/desktop/src/renderer/src/')
            ? 'apps/desktop/src/renderer/src'
            : 'apps/web/src'
        bases.push(posix.normalize(`${aliasRoot}/${specifier.slice(2)}`))
    } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
        bases.push(posix.normalize(`${posix.dirname(fromFile)}/${specifier}`))
    } else {
        return []
    }
    /** @type {string[]} */
    const candidates = []
    for (const base of bases) {
        candidates.push(base)
        for (const ext of SOURCE_EXTS) candidates.push(`${base}${ext}`)
        for (const ext of SOURCE_EXTS) candidates.push(`${base}/index${ext}`)
    }
    return candidates
}

/**
 * 基线读取的默认 ref —— ⛔ **不是 `HEAD`**：CI 里 HEAD = 被测提交自身，同一提交带「代码 + 条目」
 * 会恒绿（M3 实测）；基线必须取**目标分支**（PR 的 `github.base_ref`，本地回退 `origin/main`）。
 */
export const DEFAULT_BASE_REF = 'origin/main'

/**
 * 读 base ref 上的基线
 * @param {string} root 仓库根
 * @param {string} configPath 仓库相对路径
 * @param {string} baseRef 例如 `origin/main`
 * @returns {{ status: 'ok', config: any } | { status: 'missing-file' } | { status: 'invalid' } | { status: 'unresolved' }}
 *   `unresolved` = base ref 本身取不到（缺 fetch ⇒ fail-closed）；`missing-file` = base 无该文件（基线首建特例）
 */
export const readBaseBaseline = (root, configPath, baseRef) => {
    const git = (args) =>
        execFileSync('git', args, {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore']
        })
    try {
        git(['rev-parse', '--verify', `${baseRef}^{commit}`])
    } catch {
        return { status: 'unresolved' }
    }
    let raw
    try {
        raw = git(['show', `${baseRef}:${configPath}`])
    } catch {
        return { status: 'missing-file' }
    }
    try {
        return { status: 'ok', config: JSON.parse(raw) }
    } catch {
        return { status: 'invalid' }
    }
}

/**
 * 执行全部校验（纯函数式：根与基线可注入，便于夹具自测）
 * @param {{
 *   root?: string,
 *   configPath?: string,
 *   baseRef?: string,
 *   base?: { status: 'ok', config: any } | { status: 'missing-file' } | { status: 'unresolved' }
 * }} [options]
 * @returns {{
 *   ok: boolean,
 *   violations: string[],
 *   notes: string[],
 *   summary: {
 *     files: number,
 *     assembly: { total: number, web: number, desktop: number },
 *     type: { total: number, web: number, desktop: number },
 *     runtime: { total: number, web: number, desktop: number },
 *     runtimeList: { file: string, line: number, specifier: string }[]
 *   }
 * }}
 */
/** 空 summary（提前失败时用；字段与正常返回同形） */
const emptySummary = () => ({
    files: 0,
    scanned: 0,
    assembly: { total: 0, web: 0, desktop: 0 },
    type: { total: 0, web: 0, desktop: 0 },
    runtime: { total: 0, web: 0, desktop: 0 },
    runtimeList: []
})

export const runLayerBoundaries = (options = {}) => {
    const root = options.root ?? ROOT
    const configPath = options.configPath ?? CONFIG_PATH
    const configFile = join(root, configPath)
    /** @type {string[]} */
    const violations = []
    /** @type {string[]} */
    const notes = []

    if (!existsSync(configFile)) {
        return {
            ok: false,
            violations: [`基线文件不存在：${configPath}（守卫拒绝空转）`],
            notes,
            summary: emptySummary()
        }
    }
    // F4：自身 config 损坏也要走与其他违规同形的 FAIL 块（⛔ 不抛未捕获异常）
    let config
    try {
        config = JSON.parse(readFileSync(configFile, 'utf8'))
    } catch (error) {
        return {
            ok: false,
            violations: [
                `自身基线 JSON 解析失败：${configPath}（${/** @type {Error} */ (error).message}）` +
                    '—— 请修复该文件（守卫无法在损坏的基线上给出结论）'
            ],
            notes,
            summary: emptySummary()
        }
    }
    const patterns = config?.assembly?.patterns ?? []
    const legacyEntries = config?.legacy?.entries ?? []
    const baseRef =
        options.baseRef ?? process.env.LAYER_BOUNDARIES_BASE_REF ?? DEFAULT_BASE_REF
    const base = options.base ?? readBaseBaseline(root, configPath, baseRef)

    // —— 扫描 apps 两个根 ——
    /** @type {Map<string, { kind: 'type' | 'runtime', usages: {specifier: string, kind: 'type'|'runtime', line: number}[] }>} */
    const hits = new Map()
    let scanned = 0
    for (const rel of SCAN_ROOTS) {
        const files = walkSources(root, rel)
        if (!existsSync(join(root, rel))) {
            violations.push(`${rel}: 扫描根不存在（守卫会空转，拒绝）`)
            continue
        }
        for (const file of files) {
            scanned += 1
            const allUsages = collectUsagesOrReport(
                readFileSync(join(root, file), 'utf8'),
                file,
                violations
            )
            if (!allUsages) continue
            const usages = allUsages.filter((usage) =>
                usage.specifier.startsWith(FORBIDDEN_PREFIX)
            )
            if (usages.length === 0) continue
            const kind = usages.some((usage) => usage.kind === 'runtime') ? 'runtime' : 'type'
            hits.set(file, { kind, usages })
        }
    }
    // 校验 6：扫到 0 个源文件 ⇒ 判失败（根路径写错/扫描面为空）
    if (scanned === 0) violations.push('扫描到 0 个源文件（守卫会空转，拒绝）')

    // —— 分类：assembly / legacy / 越界 ——
    const assemblyFiles = [...hits.keys()].filter((file) => isAssemblyFile(file, patterns))
    const legacyByFile = new Map(legacyEntries.map((entry) => [entry.file, entry]))
    /** @type {{file: string, line: number, specifier: string}[]} */
    const runtimeList = []
    const counts = {
        // golden 口径的 `files` = **有命中的文件数**（assembly + type + runtime）；扫描面另报
        files: hits.size,
        scanned,
        assembly: { total: assemblyFiles.length, web: 0, desktop: 0 },
        type: { total: 0, web: 0, desktop: 0 },
        runtime: { total: 0, web: 0, desktop: 0 }
    }
    for (const file of assemblyFiles) {
        const label = labelOf(file)
        if (label === 'web' || label === 'desktop') counts.assembly[label] += 1
    }
    for (const [file, hit] of [...hits.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        const label = labelOf(file)
        const isAssembly = isAssemblyFile(file, patterns)
        const entry = legacyByFile.get(file)
        if (isAssembly) {
            // 校验 4：同一 (file, specifier) 不得同时在 assembly 与 legacy
            if (entry) {
                violations.push(`重复登记：${file} 同时在 assembly 模式与 legacy 条目里`)
            }
            continue
        }
        if (!entry) {
            // 校验 1：新增越界
            violations.push(
                `新增越界：${file}:${hit.usages[0]?.line ?? 1} 引用了 ${FORBIDDEN_PREFIX}` +
                    `（${hit.kind}，不在 assembly 也不在 legacy）`
            )
            continue
        }
        if (entry.kind !== hit.kind) {
            // 校验 2：kind 已变 ⇒ 基线失真，必须更新条目
            violations.push(
                `失效条目：${file} 登记为 ${entry.kind}，实际已是 ${hit.kind}（须更新/删除条目）`
            )
            continue
        }
        // 校验 1b：模块集合**双向**相等（M1：只按 file 取条目 ⇒ 同文件换模块/加模块都会漏）
        const actualModules = new Set(hit.usages.map((usage) => usage.specifier))
        const declaredModules = new Set(entry.modules ?? [])
        const unregistered = [...actualModules].filter((spec) => !declaredModules.has(spec))
        const stale = [...declaredModules].filter((spec) => !actualModules.has(spec))
        if (unregistered.length > 0 || stale.length > 0) {
            violations.push(
                `条目模块集合不符：${file}` +
                    (unregistered.length > 0 ? ` 未登记 [${unregistered.join(', ')}]` : '') +
                    (stale.length > 0 ? ` 已失效 [${stale.join(', ')}]` : '') +
                    '（modules 必须与实况双向相等）'
            )
            continue
        }
        if (entry.kind === 'type') {
            counts.type.total += 1
            if (label === 'web' || label === 'desktop') counts.type[label] += 1
            continue
        }
        // legacy runtime 命中：计入基线（不判红），逐文件进明细
        const line = hit.usages.find((usage) => usage.kind === 'runtime')?.line ?? 1
        const specifier =
            hit.usages.find((usage) => usage.kind === 'runtime')?.specifier ?? FORBIDDEN_PREFIX
        counts.runtime.total += 1
        if (label === 'web' || label === 'desktop') counts.runtime[label] += 1
        runtimeList.push({ file, line, specifier })
    }

    // —— 校验 2（反向）：legacy 条目必须有当前命中 ——
    for (const entry of legacyEntries) {
        const hit = hits.get(entry.file)
        if (!hit) {
            violations.push(
                `失效条目：${entry.file} 已无 ${FORBIDDEN_PREFIX} 引用（命中已消失），须删除该条目`
            )
            continue
        }
        if (isAssemblyFile(entry.file, patterns)) {
            violations.push(`重复登记：${entry.file} 既在 legacy 又命中 assembly 模式`)
            continue
        }
        if (!entry.specifier?.startsWith(FORBIDDEN_PREFIX)) {
            violations.push(`条目口径不符：${entry.file} 的 specifier 必须以 ${FORBIDDEN_PREFIX} 开头`)
        }
    }

    // —— 校验 3：与 **base ref** 基线比条目**集合**（只许减；M2：只比数量会被「删旧增新」绕过） ——
    const entryKey = (entry) => `${entry.file}::${entry.kind}`
    const currentKeys = new Set(legacyEntries.map(entryKey))
    if (base.status === 'unresolved') {
        violations.push(
            `取不到基线 ref（${baseRef}）：fail-closed（CI 需 fetch-depth 0 或显式 fetch base；⛔ 不许退回「跳过比对」）`
        )
    } else if (base.status === 'invalid') {
        violations.push(
            `基线 JSON 解析失败（fail-closed）：${baseRef}:${configPath} 内容损坏` +
                '（⛔ 不得降级为「基线首建」，否则损坏的基线会被静默绕过）'
        )
    } else if (base.status === 'missing-file') {
        // 基线首建特例：base 里没有该文件 ⇒ 允许建立（声明数校验在下面统一做）
        notes.push(
            `${baseRef} 无 ${configPath}（基线首建）⇒ 允许建立；条目数 == JSON 声明基线` +
                `（runtime ${counts.runtime.total} / type ${counts.type.total}）`
        )
    } else {
        const baseEntries = base.config?.legacy?.entries ?? []
        const baseKeys = new Set(baseEntries.map(entryKey))
        const added = [...currentKeys].filter((key) => !baseKeys.has(key))
        if (added.length > 0) {
            violations.push(
                `条目集合增加（只许减）：相对 ${baseRef} 多出 [${added.join(', ')}]` +
                    '（新增即红；失效条目必须同批删除）'
            )
        }
        notes.push(
            `基线比对：${baseRef} 条目 ${baseEntries.length} → 当前 ${legacyEntries.length}` +
                `（键 = file::kind；删除允许，新增即红）`
        )
    }

    // —— 校验 3c（F3）：`legacy.baseline` 自报数必须与实际条目数一致（稳态也校验） ——
    // 条目数需要人维护（不是 `matched` 那种守卫自算值）⇒ 声明漂移会让「只减不增」失真
    const declaredLegacy = config?.legacy?.baseline ?? {}
    const baselineDrift = []
    if (declaredLegacy.runtime !== counts.runtime.total) {
        baselineDrift.push(`runtime 声明 ${declaredLegacy.runtime} 实际 ${counts.runtime.total}`)
    }
    if (declaredLegacy.type !== counts.type.total) {
        baselineDrift.push(`type 声明 ${declaredLegacy.type} 实际 ${counts.type.total}`)
    }
    if (baselineDrift.length > 0) {
        violations.push(
            `legacy.baseline 声明与实际不符：${baselineDrift.join(' / ')}（改条目必须同步 baseline）`
        )
    }

    // —— 校验 3b：assembly **模式清单**相对 base 只许减（新增装配口即红；删除允许） ——
    // ⛔ `matched`（当前命中数）由守卫自算，写进 JSON 强制相等只会产生手抄 churn（P1 建 ports/** 就红），
    //    故不落盘、不参与判定，仅以 note 打印；真正要挡的是「悄悄给某个文件/目录新开装配口」。
    notes.push(
        `assembly：模式 ${patterns.length} 条 / 当前命中 ${counts.assembly.total}` +
            '（matched 仅展示，不参与判定）'
    )
    if (base.status === 'ok') {
        const basePatterns = new Set(
            (base.config?.assembly?.patterns ?? []).map((item) => item.file)
        )
        const addedPatterns = patterns
            .map((item) => item.file)
            .filter((file) => !basePatterns.has(file))
        if (addedPatterns.length > 0) {
            violations.push(
                `assembly 模式增加（只许减）：相对 ${baseRef} 新增 [${addedPatterns.join(', ')}]` +
                    '（新开装配口必须走 PR 评审，不得同批顺手登记）'
            )
        }
    }

    // —— 校验 5：components/** 不得 import assembly 清单中的文件 ——
    const assemblyConcrete = new Set([
        ...assemblyFiles,
        ...patterns.filter((pattern) => !pattern.file.endsWith('/**')).map((pattern) => pattern.file)
    ])
    for (const rel of SCAN_ROOTS) {
        for (const file of walkSources(root, rel)) {
            if (!file.includes('/components/')) continue
            const usages = collectUsagesOrReport(
                readFileSync(join(root, file), 'utf8'),
                file,
                violations
            )
            if (!usages) continue
            for (const usage of usages) {
                if (usage.specifier.startsWith('@nao-todo/')) continue
                const target = resolveSpecifierCandidates(file, usage.specifier).find(
                    (candidate) =>
                        assemblyConcrete.has(candidate) ||
                        isAssemblyFile(
                            candidate,
                            patterns.filter((pattern) => pattern.file.endsWith('/**'))
                        )
                )
                if (target) {
                    violations.push(
                        `components 引用装配：${file}:${usage.line} → '${usage.specifier}'（解析为 ${target}）`
                    )
                }
            }
        }
    }

    // —— 额外面：presentation* / domain-* 零容忍（类型与值都算） ——
    for (const rel of ZERO_TOLERANCE_ROOTS) {
        if (!existsSync(join(root, rel))) continue
        for (const file of walkSources(root, rel)) {
            const usages = collectUsagesOrReport(
                readFileSync(join(root, file), 'utf8'),
                file,
                violations
            )
            if (!usages) continue
            for (const usage of usages) {
                if (!usage.specifier.startsWith(FORBIDDEN_PREFIX)) continue
                violations.push(
                    `${rel} 禁引 ${FORBIDDEN_PREFIX}：${file}:${usage.line} → '${usage.specifier}'`
                )
            }
        }
    }
    const packagesDir = join(root, 'packages')
    const domainRoots = readdirSync(packagesDir)
        .filter((entry) => entry.startsWith('domain-'))
        .map((entry) => `packages/${entry}`)
    for (const rel of domainRoots) {
        for (const file of walkSources(root, rel)) {
            const usages = collectUsagesOrReport(
                readFileSync(join(root, file), 'utf8'),
                file,
                violations
            )
            if (!usages) continue
            for (const usage of usages) {
                if (!DOMAIN_FORBIDDEN.some((prefix) => usage.specifier.startsWith(prefix))) continue
                violations.push(
                    `领域层禁引：${file}:${usage.line} → '${usage.specifier}'（AC5：类型与值均为 0）`
                )
            }
        }
    }

    // —— 校验 7：domain→shared 深路径白名单（domainSharedDeep · #426 条目 6） ——
    const deepEntries = config?.domainSharedDeep?.entries ?? []
    const deepKey = (entry) => `${entry.file}::${entry.specifier}`
    const declaredDeep = new Set()
    for (const entry of deepEntries) {
        const key = deepKey(entry)
        if (declaredDeep.has(key)) {
            violations.push(
                `domainSharedDeep 重复登记：${key}（同一 (file, specifier) 只能出现一次）`
            )
        }
        declaredDeep.add(key)
    }
    const actualDeep = new Set()
    for (const rel of domainRoots) {
        for (const file of walkSources(root, rel)) {
            const usages = collectUsagesOrReport(
                readFileSync(join(root, file), 'utf8'),
                file,
                violations
            )
            if (!usages) continue
            for (const usage of usages) {
                if (!usage.specifier.startsWith('@nao-todo/shared/')) continue
                const key = `${file}::${usage.specifier}`
                actualDeep.add(key)
                if (!declaredDeep.has(key)) {
                    violations.push(
                        `domain→shared 深路径未登记（新增即红）：${file}:${usage.line} → ` +
                            `'${usage.specifier}'`
                    )
                }
            }
        }
    }
    for (const key of declaredDeep) {
        if (!actualDeep.has(key)) {
            violations.push(`domainSharedDeep 条目失效（已无引用，须删除）：${key}`)
        }
    }
    if (base.status === 'ok') {
        const baseDeep = base.config?.domainSharedDeep?.entries
        if (Array.isArray(baseDeep)) {
            const baseKeys = new Set(baseDeep.map(deepKey))
            const added = [...declaredDeep].filter((key) => !baseKeys.has(key))
            if (added.length > 0) {
                violations.push(
                    `domainSharedDeep 条目增加（只许减）：相对 ${baseRef} 新增 [${added.join(', ')}]`
                )
            }
        } else {
            notes.push(
                `${baseRef} 无 domainSharedDeep（基线首建）⇒ 允许建立 ${declaredDeep.size} 条`
            )
        }
    }
    notes.push(
        `domainSharedDeep：${actualDeep.size} 条命中 / ${declaredDeep.size} 条登记`
    )

    return {
        ok: violations.length === 0,
        violations,
        notes,
        summary: { ...counts, runtimeList }
    }
}

/** 人类可读报告（分项 + 逐文件清单，⛔ 不只吐总数） */
export const formatReport = (result) => {
    const { summary } = result
    const lines = [
        `[guard:layer-boundaries] files ${summary.files}（扫描 ${summary.scanned}）· assembly ${summary.assembly.total}` +
            `（web ${summary.assembly.web} / desktop ${summary.assembly.desktop}）· ` +
            `type ${summary.type.total}（web ${summary.type.web} / desktop ${summary.type.desktop}）· ` +
            `runtime ${summary.runtime.total}（web ${summary.runtime.web} / desktop ${summary.runtime.desktop}）`,
        `[guard:layer-boundaries] runtime 明细（${summary.runtime.total} 条，AC 只引用本分项）：`
    ]
    for (const item of summary.runtimeList) {
        lines.push(`  - ${item.file}:${item.line}  ${item.specifier}`)
    }
    for (const note of result.notes) lines.push(`[guard:layer-boundaries] 说明：${note}`)
    if (!result.ok) {
        lines.push('[guard:layer-boundaries] FAIL：')
        for (const violation of result.violations) lines.push(`  - ${violation}`)
    }
    return lines.join('\n')
}

const main = () => {
    const result = runLayerBoundaries()
    const report = formatReport(result)
    if (result.ok) {
        console.log(report)
        console.log('[guard:layer-boundaries] OK - 边界口径与基线一致（legacy 只减不增）')
        return
    }
    console.error(report)
    process.exit(1)
}

if (process.argv[1] && process.argv[1].endsWith('guard-layer-boundaries.mjs')) main()
