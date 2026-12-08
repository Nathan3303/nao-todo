#!/usr/bin/env node
/**
 * 内核守卫（DDD 收敛 P2 · Issue #421 · PRD AC6 / AC12）
 *
 * ⚠️ 口径即契约：改判据 = 改基线（PR 描述 + `qa` 复跑）；⛔ 不许为转绿放宽。
 *
 * 五道判据（任一 FAIL ⇒ exit 1）
 *  1. **零依赖**：`packages/kernel/package.json` 的 `dependencies` 必须为空对象，
 *     且不得有 `devDependencies` / `peerDependencies` / `optionalDependencies`（workspace 与运行时都不许）；
 *  2. **导出 ≤ 20**：统计 `packages/kernel/src` 下全部文件的导出符号（去重；`export *` 按被导出文件自身声明计）；
 *  3. **行 ≤ 250**：`packages/kernel/src` 下全部 .ts 的行数之和（含注释与空行，口径写死）；
 *  4. **禁深路径**：全仓（`apps/**`、`packages/**`，排除 `node_modules`）不得出现 `@nao-todo/kernel/`
 *     形式的子路径**说明符** —— 唯一入口是 `@nao-todo/kernel`。说明符取四种形态：
 *     `from '…'` / 动态 `import('…')` / 副作用 `import '…'` / `require('…')`（漏任一种即等于开放绕过面）。
 *  5. **反向依赖**：`packages/kernel/src` 下全部文件不得依赖**外部**——判据不是字符串前缀，
 *     而是**解析后的目标路径必须落在 `packages/kernel/src/` 内**（相对路径也解析；
 *     任何裸说明符 = 外部依赖 ⇒ 红）。且 `packages/shared` 下**不得再定义/再导出内核符号**
 *     （再导出认四种形态：`export *` / `export * as ns` / `export {…}` / `export type {…}`）。
 *
 * 退出码：0 通过 / 1 违规 / 2 用法错误。
 *
 * 用法：`pnpm run guard:kernel`（CI `check` 作业与既有六条同权）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { stripComments } from './lib/strip-comments.mjs'

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
export const KERNEL_DIR = 'packages/kernel'
export const KERNEL_SRC = 'packages/kernel/src'
export const MAX_EXPORTS = 20
export const MAX_LINES = 250
export const KERNEL_PACKAGE = '@nao-todo/kernel'

/** 内核符号（`shared` 不得再定义/再导出这些名字 · 判据 5） */
export const KERNEL_SYMBOLS = [
    'Pagination',
    'WithNull',
    'GoError',
    'GoLike',
    'GoLikeAsync',
    'GoSuccess',
    'GoFailure',
    'GoWithoutReturnValue',
    'Go',
    'GoAsync',
    'NullableString',
    'NullableDateString',
    'GetTasksOptions',
    'GetTasksSortOptions',
    'TaskColumnOptions',
    'defaultColumns',
    'JsonStringValueObject',
    'isAbsentValue',
    'valuesEqual'
]

const SOURCE_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.vue']
/**
 * 反例夹具：守卫**自身**的夹具里会故意写违规文本（深路径 / 内核符号 / shim 再导出）。
 * ⚠️ 只豁免这一个文件 —— ⛔ 不要退回「整个 `__tests__` 目录跳过」：那会顺带豁免全仓所有测试
 * （以后有人在测试里写深路径 / 定义内核符号就无人管）。新增豁免须 arch 同意。
 */
const EXEMPT_FIXTURE_FILES = new Set(['packages/shared/__tests__/guard-kernel.test.ts'])
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'out', 'build', 'coverage', '.git', '.vite-hooks'])

/**
 * 递归收集源文件（仓库相对路径）
 * @param {string} root
 * @param {string} rel
 * @returns {string[]}
 */
export const walkSources = (root, rel) => {
    /** @type {string[]} */
    const files = []
    const abs = join(root, rel)
    if (!existsSync(abs)) return files
    const visit = (dirAbs, dirRel) => {
        for (const entry of readdirSync(dirAbs)) {
            if (IGNORE_DIRS.has(entry)) continue
            const childAbs = join(dirAbs, entry)
            const childRel = `${dirRel}/${entry}`
            if (statSync(childAbs).isDirectory()) {
                visit(childAbs, childRel)
                continue
            }
            if (!SOURCE_EXTS.some((ext) => entry.endsWith(ext))) continue
            files.push(childRel)
        }
    }
    visit(abs, rel)
    return files
}

/**
 * 提取源码里的全部**模块说明符**（四种形态，F1）
 * @description `from '…'` / 动态 `import('…')` / 副作用 `import '…'` / `require('…')`。
 *              只认 `from` 会给「动态导入/副作用导入/require」留绕过面（QA T849 实测）。
 *              **模板字面量**（Issue #426 G2）：无反引号内插值的 `` import(`…`) `` 与单/双引号同属
 *              静态说明符，照常判红/绿；含 `${…}` 的无法静态校验 ⇒ 标 `interpolated: true`，
 *              由判据 fail-closed 拦截（不得静默放行）。
 *              **先掩码注释**（Issue #426 G1）：注释里的 `import { Go } from '@nao-todo/kernel/src/golang'`
 *              是说明文字，不是真实依赖；不剥即误红。掩码长度不变 ⇒ `index` 仍可直接对回原文。
 * @param {string} source
 * @returns {{ specifier: string, index: number, interpolated: boolean }[]}
 */
export const collectSpecifiers = (source) => {
    /** @type {{ specifier: string, index: number, interpolated: boolean }[]} */
    const out = []
    const code = stripComments(source)
    /** @type {RegExp[]} */
    const quotedPatterns = [
        /\bfrom\s*(['"])([^'"]+)\1/g,
        /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
        /\bimport\s+(['"])([^'"]+)\1/g,
        /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g
    ]
    for (const re of quotedPatterns) {
        for (const match of code.matchAll(re)) {
            out.push({ specifier: match[2], index: match.index ?? 0, interpolated: false })
        }
    }
    /** 无反引号内插值的模板字面量 = 静态说明符；含 `${…}` ⇒ interpolated（fail-closed） */
    const templatePatterns = [
        /\bfrom\s*`([^`]*)`/g,
        /\bimport\s*\(\s*`([^`]*)`\s*\)/g,
        /\bimport\s+`([^`]*)`/g,
        /\brequire\s*\(\s*`([^`]*)`\s*\)/g
    ]
    for (const re of templatePatterns) {
        for (const match of code.matchAll(re)) {
            const specifier = match[1]
            out.push({
                specifier,
                index: match.index ?? 0,
                interpolated: specifier.includes('${')
            })
        }
    }
    return out
}

/**
 * 行数口径 = **逻辑行数**：`\n` 数 +（非空且不以 `\n` 结尾 ? 1 : 0）
 * @description 仓内 `.editorconfig` 为 `insert_final_newline = false` ⇒ 末行通常无换行符；
 *              只数 `\n` 会把「单行无换行文件」计 0（静默少计）。补末行后单行文件 = 1。
 *              ⛔ 不再宣称与 `wc -l` 等价（`wc -l` 对无尾换行的文件会少计 1）。改口径 = 改基线。
 */
export const countLines = (source) =>
    (source.match(/\n/g) ?? []).length + (source.length > 0 && !source.endsWith('\n') ? 1 : 0)

/**
 * 统计一段源码里声明的导出符号
 * @param {string} source
 * @returns {string[]}
 */
export const collectExportNames = (source) => {
    /** @type {string[]} */
    const names = []
    for (const match of source.matchAll(
        /export\s+(?:declare\s+)?(?:abstract\s+)?(?:type|interface|class|const|let|var|function|enum)\s+([A-Za-z_$][\w$]*)/g
    )) {
        names.push(match[1])
    }
    for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
        for (const item of match[1].split(',')) {
            const name = item
                .trim()
                .replace(/^type\s+/, '')
                .split(/\s+as\s+/)
                .pop()
                ?.trim()
            if (name && /^[A-Za-z_$][\w$]*$/.test(name)) names.push(name)
        }
    }
    return names
}

/** 是否 `export *` 形态（符号由被导出文件自身声明计） */
const hasStarExport = (source) => /export\s+(?:type\s+)?\*\s+from/.test(source)

/**
 * 执行五道判据（根可注入，便于夹具自测）
 * @param {{ root?: string }} [options]
 * @returns {{
 *   ok: boolean,
 *   violations: string[],
 *   notes: string[],
 *   stats: { exports: number, exportNames: string[], lines: number, files: number }
 * }}
 */
export const runKernelGuard = (options = {}) => {
    const root = options.root ?? ROOT
    /** @type {string[]} */
    const violations = []
    /** @type {string[]} */
    const notes = []
    const stats = { exports: 0, exportNames: /** @type {string[]} */ ([]), lines: 0, files: 0 }

    // —— 判据 1：零依赖 ——
    const pkgFile = join(root, KERNEL_DIR, 'package.json')
    if (!existsSync(pkgFile)) {
        violations.push(`${KERNEL_DIR}/package.json 不存在（守卫拒绝空转）`)
    } else {
        const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'))
        const deps = pkg.dependencies ?? {}
        if (Object.keys(deps).length > 0) {
            violations.push(
                `kernel 必须零依赖：dependencies = ${JSON.stringify(deps)}（workspace / 运行时都不许）`
            )
        }
        for (const field of ['devDependencies', 'peerDependencies', 'optionalDependencies']) {
            if (pkg[field] && Object.keys(pkg[field]).length > 0) {
                violations.push(`kernel 不得声明 ${field}：${JSON.stringify(pkg[field])}`)
            }
        }
        if (pkg.private !== true) violations.push('kernel 必须 private: true（内部包，不外发）')
        if (pkg.main !== 'src/index.ts') {
            violations.push(`kernel 单一入口：main 必须为 src/index.ts，实际 ${String(pkg.main)}`)
        }
        if (pkg.exports) violations.push('kernel 不得声明 exports（会开放深路径导入）')
    }

    // —— 判据 2/3：导出数与行数 ——
    const srcFiles = walkSources(root, KERNEL_SRC)
    stats.files = srcFiles.length
    if (srcFiles.length === 0) violations.push(`${KERNEL_SRC} 下扫描到 0 个源文件（守卫拒绝空转）`)
    /** @type {Set<string>} */
    const exportNames = new Set()
    let starred = 0
    for (const file of srcFiles) {
        const source = readFileSync(join(root, file), 'utf8')
        for (const name of collectExportNames(source)) exportNames.add(name)
        if (hasStarExport(source)) starred += 1
        stats.lines += countLines(source)
    }
    stats.exports = exportNames.size
    stats.exportNames = [...exportNames].sort()
    if (stats.exports > MAX_EXPORTS) {
        violations.push(
            `导出数超上限：${stats.exports} > ${MAX_EXPORTS}（⛔ 不许删导出凑数，先报 PM/arch）`
        )
    }
    if (stats.lines > MAX_LINES) {
        violations.push(`行数超上限：${stats.lines} > ${MAX_LINES}（${KERNEL_SRC} 合计）`)
    }
    notes.push(
        `kernel：${stats.files} 文件 / ${stats.lines} 行 / ${stats.exports} 导出` +
            (starred > 0 ? `（${starred} 个文件含 export *，符号按其自身声明计）` : '')
    )

    // —— 判据 4：全仓禁深路径导入 ——
    /** @type {string[]} */
    const repoFiles = []
    for (const top of ['apps', 'packages']) {
        if (!existsSync(join(root, top))) continue
        repoFiles.push(...walkSources(root, top))
    }
    for (const file of repoFiles) {
        if (EXEMPT_FIXTURE_FILES.has(file)) continue
        const source = readFileSync(join(root, file), 'utf8')
        for (const { specifier, interpolated } of collectSpecifiers(source)) {
            if (interpolated) {
                violations.push(
                    `kernel 动态说明符无法静态校验：${file} → \`${specifier}\`（fail-closed：含 \${} 插值，需静态化或显式豁免）`
                )
                continue
            }
            if (!specifier.startsWith(`${KERNEL_PACKAGE}/`)) continue
            violations.push(`kernel 禁深路径导入：${file} → '${specifier}'（只许 @nao-todo/kernel）`)
        }
    }

    // —— 判据 5a：kernel 内不得依赖外部（按**解析后的路径**判定，相对路径也解析） ——
    for (const file of srcFiles) {
        const source = readFileSync(join(root, file), 'utf8')
        for (const { specifier, interpolated } of collectSpecifiers(source)) {
            if (interpolated) {
                violations.push(
                    `kernel 外部依赖（动态说明符无法静态校验）：${file} → \`${specifier}\`（fail-closed）`
                )
                continue
            }
            if (!specifier.startsWith('.')) {
                violations.push(
                    `kernel 外部依赖：${file} → '${specifier}'（kernel 必须零 workspace / 运行时依赖）`
                )
                continue
            }
            const resolved = posix.normalize(posix.join(posix.dirname(file), specifier))
            if (!resolved.startsWith(`${KERNEL_SRC}/`)) {
                violations.push(
                    `kernel 越出 src：${file} → '${specifier}'（解析为 ${resolved}，必须落在 ${KERNEL_SRC}/ 内）`
                )
            }
        }
    }

    // —— 判据 5b：shared 不得再定义 / 再导出内核符号（防搬完又长回去） ——
    const symbolRe = new RegExp(
        `export\\s+(?:declare\\s+)?(?:type|interface|class|const|let|var|function|enum)\\s+(${KERNEL_SYMBOLS.join('|')})\\b`
    )
    for (const file of walkSources(root, 'packages/shared')) {
        if (EXEMPT_FIXTURE_FILES.has(file)) continue
        const source = readFileSync(join(root, file), 'utf8')
        const defined = symbolRe.exec(source)
        if (defined) {
            violations.push(`shared 不得再定义内核符号：${file} 定义了 ${defined[1]}`)
        }
        for (const match of source.matchAll(
            /\bexport\s+(?:type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s+from\s*(['"])([^'"]+)\1/g
        )) {
            const specifier = match[2]
            if (
                specifier === KERNEL_PACKAGE ||
                specifier.startsWith(`${KERNEL_PACKAGE}/`)
            ) {
                violations.push(`shared 不得把 kernel 再导出成 shim：${file} → '${specifier}'`)
            }
        }
    }

    return { ok: violations.length === 0, violations, notes, stats }
}

/** 人类可读报告 */
export const formatReport = (result) => {
    const { stats } = result
    const lines = [
        `[guard:kernel] ${stats.files} 文件 · ${stats.lines} 行（上限 ${MAX_LINES}）· ` +
            `${stats.exports} 导出（上限 ${MAX_EXPORTS}）`,
        `[guard:kernel] 导出清单（${stats.exportNames.length}）：${stats.exportNames.join(', ')}`
    ]
    for (const note of result.notes) lines.push(`[guard:kernel] 说明：${note}`)
    if (!result.ok) {
        lines.push('[guard:kernel] FAIL：')
        for (const violation of result.violations) lines.push(`  - ${violation}`)
    }
    return lines.join('\n')
}

const main = () => {
    const result = runKernelGuard()
    if (result.ok) {
        console.log(formatReport(result))
        console.log('[guard:kernel] OK - 内核零依赖 / 体积达上限 / 单入口 / shared 无内核符号')
        return
    }
    console.error(formatReport(result))
    process.exit(1)
}

if (process.argv[1] && process.argv[1].endsWith('guard-kernel.mjs')) main()
