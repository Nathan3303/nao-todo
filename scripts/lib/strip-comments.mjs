/**
 * 注释掩码（守卫共用 · 单一实现）
 *
 * 口径（P0 已定，勿改；见 `guard-layer-boundaries.mjs` 头注释 M4 / F2）：
 *  1. **掩码**而非删除：注释字符换成等量空格，换行原样保留 ⇒ 行号 / 列号零偏移；
 *  2. 字符串 / 模板字面量原样保留（内部 `/*`、`*\/` 不当注释）；
 *  3. `/` 三义消歧：正则字面量 / 除号 / 注释。只有前一「有效 token」在
 *     `REGEX_PREFIX_TOKENS` 内才尝试按正则读；读不出收尾 `/`（如遇到换行）⇒ 按普通字符处理；
 *  4. **未闭合 `/*` 不当注释**，原样保留（否则后续真实 import 会被吞成恒绿，F2）。
 *
 * 以前 `guard-layer-boundaries` / `guard-barrel-imports` / `guard-mobile-imports` 各写一份，
 * 口径漂移风险高；本文件是唯一实现（Issue #426 G1）。
 */

/** 允许 `/` 进入**正则字面量**态的前一「有效 token」（启发式；`a / b` 这类标识符前导不得入集合） */
const REGEX_PREFIX_TOKENS = new Set([
    '=',
    '(',
    ',',
    ':',
    '!',
    '&',
    '|',
    '?',
    '{',
    '}',
    ';',
    '[',
    '>',
    'return',
    'typeof',
    'case',
    'yield',
    'else',
    'do'
])

/**
 * 尝试从 `start`（`/` 的位置）读取一个正则字面量
 * @description 按转义 `\` 与字符类 `[...]` 跳过；遇到换行即判「不是正则」（fail-safe，避免吞掉大段代码）。
 * @returns {number} 收尾 `/`（含 flags）之后的下标；读不出 ⇒ -1
 */
const readRegexLiteral = (src, start) => {
    let i = start + 1
    let inClass = false
    while (i < src.length) {
        const ch = src[i]
        if (ch === '\\') {
            i += 2
            continue
        }
        if (ch === '\n') return -1
        if (ch === '[') {
            inClass = true
            i += 1
            continue
        }
        if (ch === ']') {
            inClass = false
            i += 1
            continue
        }
        if (ch === '/' && !inClass) {
            let j = i + 1
            while (j < src.length && /[a-z]/i.test(src[j])) j += 1
            return j
        }
        i += 1
    }
    return -1
}

/**
 * 掩码源码里的注释（保留字符串 / 正则字面量与全部换行）
 * @param {string} src
 * @returns {string}
 */
export const stripComments = (src) => {
    let out = ''
    let i = 0
    const n = src.length
    /** 上一个有效 token（标识符 / 数字 / 字符串 / 正则 / 标点）；注释不改变它 */
    let prevToken = ''
    while (i < n) {
        const c = src[i]
        // 字符串 / 模板字面量：原样保留（内部 `/*` 不当注释）
        if (c === '"' || c === "'" || c === '`') {
            const quote = c
            out += c
            i += 1
            while (i < n) {
                if (src[i] === '\\') {
                    out += src.slice(i, i + 2)
                    i += 2
                    continue
                }
                out += src[i]
                if (src[i] === quote) {
                    i += 1
                    break
                }
                i += 1
            }
            prevToken = 'str'
            continue
        }
        // 标识符 / 关键字（`return` / `typeof` / `case` 会进 previous-token）
        if (/[A-Za-z_$]/.test(c)) {
            let j = i + 1
            while (j < n && /[\w$]/.test(src[j])) j += 1
            const word = src.slice(i, j)
            out += word
            prevToken = word
            i = j
            continue
        }
        // 数字
        if (/[0-9]/.test(c)) {
            let j = i + 1
            while (j < n && /[\w.]/.test(src[j])) j += 1
            out += src.slice(i, j)
            prevToken = 'num'
            i = j
            continue
        }
        // `/`：正则字面量 / 除号 / 注释 三义消歧
        if (c === '/' && REGEX_PREFIX_TOKENS.has(prevToken)) {
            const regexEnd = readRegexLiteral(src, i)
            if (regexEnd > 0) {
                // 正则字面量整体保留（其内部 `/*`、`*/` 均不当注释）
                out += src.slice(i, regexEnd)
                i = regexEnd
                prevToken = 'regex'
                continue
            }
            // 读不出收尾 ⇒ 按普通字符处理（不进入注释态，避免吞掉后续代码）
            out += c
            prevToken = '/'
            i += 1
            continue
        }
        if (c === '/' && src[i + 1] === '/') {
            // 行注释：掩码为等量空格（保留列宽与后续换行），避免行号/列号偏移
            const nl = src.indexOf('\n', i)
            const stop = nl === -1 ? n : nl
            out += src.slice(i, stop).replace(/[^\n]/g, ' ')
            i = stop
            continue
        }
        if (c === '/' && src[i + 1] === '*') {
            const end = src.indexOf('*/', i + 2)
            if (end === -1) {
                // 兜底：找不到配对的 `*/` ⇒ 不当注释、原样保留（否则后续真实 import 会被吞）
                out += c
                prevToken = '/'
                i += 1
                continue
            }
            // 注释：掩码为等量空格，**保留换行与长度**（M4：行号/列号都不偏移）
            out += src.slice(i, end + 2).replace(/[^\n]/g, ' ')
            i = end + 2
            continue
        }
        out += c
        if (!/\s/.test(c)) prevToken = c
        i += 1
    }
    return out
}
