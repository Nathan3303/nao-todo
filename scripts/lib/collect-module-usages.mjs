/**
 * 模块说明符收集（TS Compiler API · Issue #432 第 1 步）
 *
 * 为什么换语法解析：`stripComments` 的「正则/除号/注释」启发式在
 * `await /[a/*]/` + 尾部块注释 + 中间越界 import 的构造下会把中间真实 import 整体吞掉
 * （`#423` 同族漏拦，`#432`）。AST 没有三义歧义。
 *
 * 口径：
 *  - 覆盖 `import … from` / `export … from`（含 `export *` / `export * as ns`）/
 *    `import('…')` / `require('…')` / `import x = require('…')`；
 *  - `kind`：`import type` / 全 `{ type A }` / `export type` ⇒ `type`；默认 / 命名空间 /
 *    混合 / 值再导出 / 副作用 / 动态 / require ⇒ `runtime`（fail-closed，与旧分类器一致）；
 *  - `line`：**说明符所在行**（多行 import 取 `from` 那行；1-based，`.vue` 为文件真实行号）；
 *  - `.vue`：取全部 `<script>` / `<script setup>` 块，按 `lang` 选 ScriptKind；
 *    未闭合 `<script>` / 未知 `lang` / 语法诊断 ⇒ **抛 `ModuleParseError`**（fail-closed）。
 *
 * ⛔ 解析失败不得静默返回空集（空集 = 恒绿）；调用方须转成违规并打印 文件:行 诊断摘要。
 */
import ts from 'typescript'

/**
 * 解析失败（fail-closed）；`message` 已含文件、行号与诊断摘要，可直接进违规列表。
 */
export class ModuleParseError extends Error {
    /**
     * @param {string} fileName
     * @param {{ line: number, message: string }[]} diagnostics
     */
    constructor(fileName, diagnostics) {
        const detail = diagnostics
            .map((item) => `${fileName}:${item.line} ${item.message}`)
            .join('；')
        super(`解析失败：${detail}`)
        this.name = 'ModuleParseError'
        this.fileName = fileName
        this.diagnostics = diagnostics
    }
}

/** 扩展名 → ScriptKind（`.vue` 由 `<script lang>` 决定） */
const SCRIPT_KINDS = {
    ts: ts.ScriptKind.TS,
    tsx: ts.ScriptKind.TSX,
    js: ts.ScriptKind.JS,
    jsx: ts.ScriptKind.JSX
}

/** 按文件名推断脚本类型（默认 TS） */
const kindFromFileName = (fileName) => {
    const lower = fileName.toLowerCase()
    if (lower.endsWith('.tsx')) return 'tsx'
    if (lower.endsWith('.jsx')) return 'jsx'
    if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'js'
    return 'ts'
}

/** 统计 `pos` 之前的换行数（用于 `.vue` 块内行号 → 文件行号） */
const newlinesBefore = (source, pos) => {
    let count = 0
    for (let i = 0; i < pos; i += 1) if (source[i] === '\n') count += 1
    return count
}

/** 解析一段脚本文本；有语法诊断 ⇒ 抛 fail-closed（行号按块内 1-based） */
const parseScript = (text, fileName, kind, lineOffset) => {
    const sourceFile = ts.createSourceFile(
        fileName,
        text,
        ts.ScriptTarget.Latest,
        true,
        SCRIPT_KINDS[kind]
    )
    const diagnostics = sourceFile.parseDiagnostics ?? []
    if (diagnostics.length > 0) {
        throw new ModuleParseError(
            fileName,
            diagnostics.map((diagnostic) => ({
                line:
                    sourceFile.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line +
                    1 +
                    lineOffset,
                message: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
            }))
        )
    }
    return sourceFile
}

/**
 * 抽取 `.vue` 的全部 `<script>` 块（`<script setup>` 同属 `<script>`）
 * @returns {{ text: string, kind: string, lineOffset: number }[]}
 */
const extractVueScripts = (source, fileName) => {
    /** @type {{ text: string, kind: string, lineOffset: number }[]} */
    const blocks = []
    for (const match of source.matchAll(/<script\b([^>]*)>/gi)) {
        const attrs = match[1] ?? ''
        const contentStart = (match.index ?? 0) + match[0].length
        const closeIndex = source.toLowerCase().indexOf('</script>', contentStart)
        const lineOffset = newlinesBefore(source, contentStart)
        if (closeIndex === -1) {
            throw new ModuleParseError(fileName, [
                { line: lineOffset + 1, message: '未闭合的 <script> 块' }
            ])
        }
        const langMatch = /\blang\s*=\s*["']([^"']+)["']/i.exec(attrs)
        const lang = (langMatch?.[1] ?? 'ts').toLowerCase()
        const kind = lang === 'tsx' ? 'tsx' : lang === 'js' ? 'js' : lang === 'jsx' ? 'jsx' : lang === 'ts' ? 'ts' : null
        if (!kind) {
            throw new ModuleParseError(fileName, [
                { line: lineOffset + 1, message: `不支持的 <script lang="${lang}">` }
            ])
        }
        blocks.push({ text: source.slice(contentStart, closeIndex), kind, lineOffset })
    }
    return blocks
}

/** import 声明分类（与旧 `classifyStatementHead` 同口径） */
const classifyImport = (node) => {
    const clause = node.importClause
    if (!clause) return 'runtime' // 副作用 import
    if (clause.isTypeOnly) return 'type'
    if (clause.name) return 'runtime' // 默认导入
    const bindings = clause.namedBindings
    if (!bindings) return 'runtime'
    if (ts.isNamespaceImport(bindings)) return 'runtime'
    if (ts.isNamedImports(bindings)) {
        const elements = bindings.elements
        if (elements.length > 0 && elements.every((element) => element.isTypeOnly)) return 'type'
    }
    return 'runtime'
}

/** export 声明分类（与旧分类器同口径） */
const classifyExport = (node) => {
    if (node.isTypeOnly) return 'type'
    const clause = node.exportClause
    if (clause && ts.isNamedExports(clause)) {
        const elements = clause.elements
        if (elements.length > 0 && elements.every((element) => element.isTypeOnly)) return 'type'
    }
    return 'runtime'
}

/** 动态 import / require 的第一个实参：无插值字符串/模板 ⇒ 静态；含 `${…}` ⇒ `interpolated: true`（fail-closed） */
const expressionSpecifier = (node, sourceFile) => {
    if (!node) return null
    if (ts.isStringLiteralLike(node)) {
        return { text: node.text, start: node.getStart(sourceFile), interpolated: false }
    }
    if (ts.isTemplateExpression(node)) {
        // TemplateExpression 必有插值；保留原文（含 `${…}`）供告警片段使用
        return {
            text: node.getText(sourceFile).slice(1, -1),
            start: node.getStart(sourceFile),
            interpolated: true
        }
    }
    return null
}

/**
 * 从已解析的 SourceFile 收集说明符
 * @param {ts.SourceFile} sourceFile
 * @param {number} lineOffset `.vue` 块在文件中的行偏移
 * @param {{ specifier: string, kind: 'type' | 'runtime', line: number, interpolated: boolean }[]} out
 */
const collectFromSourceFile = (sourceFile, lineOffset, out) => {
    const lineOf = (pos) =>
        sourceFile.getLineAndCharacterOfPosition(pos).line + 1 + lineOffset
    /** @type {(node: ts.Node) => void} */
    const visit = (node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
            out.push({
                specifier: node.moduleSpecifier.text,
                kind: classifyImport(node),
                line: lineOf(node.moduleSpecifier.getStart(sourceFile)),
                interpolated: false
            })
        } else if (
            ts.isExportDeclaration(node) &&
            node.moduleSpecifier &&
            ts.isStringLiteralLike(node.moduleSpecifier)
        ) {
            out.push({
                specifier: node.moduleSpecifier.text,
                kind: classifyExport(node),
                line: lineOf(node.moduleSpecifier.getStart(sourceFile)),
                interpolated: false
            })
        } else if (
            ts.isImportEqualsDeclaration(node) &&
            ts.isExternalModuleReference(node.moduleReference) &&
            ts.isStringLiteralLike(node.moduleReference.expression)
        ) {
            const expression = node.moduleReference.expression
            out.push({
                specifier: expression.text,
                kind: 'runtime',
                line: lineOf(expression.getStart(sourceFile)),
                interpolated: false
            })
        } else if (ts.isCallExpression(node)) {
            const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword
            const isRequire =
                ts.isIdentifier(node.expression) && node.expression.text === 'require'
            if (isDynamicImport || isRequire) {
                const specifier = expressionSpecifier(node.arguments[0], sourceFile)
                if (specifier) {
                    out.push({
                        specifier: specifier.text,
                        kind: 'runtime',
                        line: lineOf(specifier.start),
                        interpolated: specifier.interpolated
                    })
                }
            }
        }
        ts.forEachChild(node, visit)
    }
    visit(sourceFile)
}

/**
 * 收集源码里的全部模块说明符
 * @param {string} source 源码原文（⛔ 不要传掩码文本：会丢语句）
 * @param {{ fileName?: string }} [options]
 * @returns {{ specifier: string, kind: 'type' | 'runtime', line: number, interpolated: boolean }[]}
 * @throws {ModuleParseError} 语法诊断 / 无法取到语句（fail-closed）
 */
export const collectModuleUsages = (source, options = {}) => {
    const fileName = options.fileName ?? 'file.ts'
    /** @type {{ specifier: string, kind: 'type' | 'runtime', line: number, interpolated: boolean }[]} */
    const usages = []
    if (fileName.toLowerCase().endsWith('.vue')) {
        // 无 `<script>` 块 ⇒ 0 条（合法，如纯模板组件）
        for (const block of extractVueScripts(source, fileName)) {
            const sourceFile = parseScript(block.text, fileName, block.kind, block.lineOffset)
            collectFromSourceFile(sourceFile, block.lineOffset, usages)
        }
        return usages
    }
    const sourceFile = parseScript(source, fileName, kindFromFileName(fileName), 0)
    collectFromSourceFile(sourceFile, 0, usages)
    return usages
}
