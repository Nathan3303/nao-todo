import { describe, expect, it } from 'vite-plus/test'

/**
 * T811 / AC8 —— `tasks` 写入归一唯一落点 = `taskEntityToRecord`（源级守卫）
 *
 * 真源：PRD §五「写入唯一入口」/ AC8 · ADR「后果与风险」· 架构评审「数据通道与迁移路径」
 *
 * 守卫规则（静态，扫描 `packages/infrastructure/src/**` 非测试源码）：
 *  ① 任何 `tasks` 记录写入调用（`putWithSyncBase(AndEnqueue)` 的目标表 = tasks）**不得**
 *     出现裸 `parentTaskId / deletedAt / archivedAt / givenUpAt: null | undefined`
 *     —— 这些字段不是合法 IDB 键 ⇒ 该行不进复合索引 ⇒ 列表缺行；
 *  ② 直接 `db.tasks.put/bulkPut/add` 视为绕过唯一落点（pull / 本地写都必须经 converter）；
 *  ③ 传入**手写整行对象字面量**（`{` 且无 `...` 展开、无 `taskEntityToRecord(`）视为绕过；
 *  ④ 空值判据看**值表达式**而非字面量：三元分支（`cond ? now : null`）、变量中转
 *     （`const v = null` ⇒ `{ ...record, archivedAt: v }`）、赋值式（`obj.archivedAt = null`）
 *     均必红。唯一豁免 = `*Entity` 变量上的赋值（实体层 `null` 合法，落库前由 converter 归一）；
 *     作用域 = 进入 `tasks` 写入的表达式（同文件其他表的同名字段允许 `null`）。
 *  ⑤ 唯一写入落点 `taskEntityToRecord` 的函数体**无条件**扫描（不依赖本文件是否调
 *     `putWithSyncBase`，且零豁免）——否则 converter 自己的回退改动能从门控里逃逸。
 *
 * 「合规写法必绿 / 绕过写法必红」由同一 `scanSources` 的合成夹具自证（变异映射见交付回执）。
 */

interface Violation {
    file: string
    reason: string
    snippet: string
}

/** 取 `(` 到配对 `)` 之间的文本（简单括号计数；本仓写入参数内无含括号的字符串字面量） */
const extractCall = (source: string, openIndex: number): string => {
    let depth = 0
    for (let i = openIndex; i < source.length; i += 1) {
        const ch = source[i]
        if (ch === '(') depth += 1
        else if (ch === ')') {
            depth -= 1
            if (depth === 0) return source.slice(openIndex, i + 1)
        }
    }
    return source.slice(openIndex)
}

const DIRECT_WRITE_RE = /\.tasks\.(?:put|bulkPut|add)\s*\(/g
const PUT_CALL_RE = /\bputWithSyncBase(?:AndEnqueue)?\(/g

/** 索引戳字段：记录层空值必须写 `''`（`null`/`undefined` 不是合法 IDB 键） */
const STAMP_FIELD_RE = /\b(parentTaskId|deletedAt|archivedAt|givenUpAt)\b/g
const NULLISH_RE = /\b(?:null|undefined)\b/
const MAX_VALUE_SPAN = 400

/**
 * 取 `start` 起的「值表达式」文本
 * @description 括号内不截断；顶层遇 `,` `;` 或换行即止（换行后若紧跟 `?` `:` `.` 说明表达式续行，
 *              继续读 —— 三元式常被格式化成多行）。
 */
const readValueSpan = (source: string, start: number): string => {
    let depth = 0
    for (let i = start; i < source.length && i - start < MAX_VALUE_SPAN; i += 1) {
        const ch = source[i]
        if (ch === '(' || ch === '[' || ch === '{') depth += 1
        else if (ch === ')' || ch === ']' || ch === '}') {
            if (depth === 0) return source.slice(start, i)
            depth -= 1
        } else if (depth === 0 && (ch === ',' || ch === ';')) return source.slice(start, i)
        else if (depth === 0 && ch === '\n') {
            const next = source.slice(i + 1).replace(/^\s+/, '')[0]
            if (next !== '?' && next !== ':' && next !== '.') return source.slice(start, i)
        }
    }
    return source.slice(start, start + MAX_VALUE_SPAN)
}

/** 类型注解（`archivedAt: string | null` 等）不是值表达式 ⇒ 不是写入判据 */
const TYPE_ANNOTATION_RE = /^\s*(?:string|number|boolean|Date|[\w$.]*Entity|[\w$.]*Record)\b/

/**
 * 空值别名（变量中转）
 * @description `const v = null` / `const stamp = cond ? now : null` / `const b = a`（两轮覆盖链式）。
 *              仅用于「被当作索引戳字段值」的判定，不单独成违规。
 */
const collectNullAliases = (source: string): Set<string> => {
    const decls: { name: string; span: string }[] = []
    const declRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n;]+)?=(?!=)/g
    for (const match of source.matchAll(declRe)) {
        decls.push({ name: match[1]!, span: readValueSpan(source, match.index! + match[0].length) })
    }
    const aliases = new Set<string>()
    const refersAlias = (span: string) =>
        [...aliases].some((name) => new RegExp(`\\b${name}\\b`).test(span))
    for (let round = 0; round < 2; round += 1) {
        for (const decl of decls) {
            if (aliases.has(decl.name)) continue
            if (NULLISH_RE.test(decl.span) || refersAlias(decl.span)) aliases.add(decl.name)
        }
    }
    return aliases
}

/**
 * 领域实体变量（`TaskEntity` 等）
 * @description 实体层 `null` 是合法空值（落库前由 `taskEntityToRecord` 归一）⇒ 实体变量上的
 *              **赋值式**不算记录写入。识别口径（只认类型 / 构造 / 命名约定，⛔ 不做模糊名字猜测）：
 *              ① `*Entity` 类型注解；② 初值来自 `*RecordToEntity(...)` / `new *Entity(...)`；
 *              ③ 变量名以 `Entity` 结尾（仓内实体命名约定）。
 *              属性式**全量判、不豁免**；`taskEntityToRecord` 函数体内**零豁免**（见下方二次扫描）。
 */
const ENTITY_DECL_RES: RegExp[] = [
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[\w$.]*Entity\b/g,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:[\w$.]+RecordToEntity\s*\(|new\s+[\w$.]*Entity\b)/g,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*Entity)\s*[:=]/g
]

const collectEntityVars = (source: string): Set<string> => {
    const names = new Set<string>()
    for (const re of ENTITY_DECL_RES) {
        for (const match of source.matchAll(re)) names.add(match[1]!)
    }
    return names
}

/**
 * 索引戳字段裸空值扫描（属性式 + 赋值式）
 * @description 判据 = 字段右侧的**值表达式**含 `null`/`undefined` 或空值别名 ⇒ 必红。
 *              覆盖：`archivedAt: null` · `archivedAt: cond ? now : null` ·
 *              `obj.archivedAt = null` · `const v = null; { ...record, archivedAt: v }`。
 * @param allowEntityExemption `false` ⇒ 实体豁免失效（扫 `taskEntityToRecord` 函数体时用：
 *              它是唯一写入落点，若它也豁免就成自证循环）
 */
const scanStampFieldsInText = (
    file: string,
    text: string,
    aliases: Set<string>,
    entityVars: Set<string>
): Violation[] => {
    const isNullish = (span: string): boolean =>
        NULLISH_RE.test(span) || [...aliases].some((name) => new RegExp(`\\b${name}\\b`).test(span))
    const violations: Violation[] = []
    for (const match of text.matchAll(STAMP_FIELD_RE)) {
        const field = match[1]!
        const before = text[match.index! - 1] ?? ''
        if (/[\w$'"]/.test(before)) continue // 标识符内部 / 字符串内的同名词
        const after = text.slice(match.index! + field.length)
        const sep = /^\s*(:|=)(?![=:>])/.exec(after)
        if (!sep) continue // 比较运算 / 类型别名 / 函数引用
        if (sep[1] === '=' && before !== '.') continue // 赋值式只认 `目标.field = ...`
        const span = readValueSpan(text, match.index! + field.length + sep[0].length)
        if (TYPE_ANNOTATION_RE.test(span)) continue
        if (!isNullish(span)) continue
        if (sep[1] === '=') {
            const owner = /([A-Za-z_$][\w$]*)\s*$/.exec(text.slice(0, match.index! - 1))
            if (owner && entityVars.has(owner[1]!)) continue
        }
        violations.push({
            file,
            reason: '任务写入携带裸 null/undefined 索引字段（非法 IDB 键）',
            snippet: `${field}${sep[0]}${span}`.slice(0, 160)
        })
    }
    return violations
}

/**
 * 任务记录写入的表达式作用域
 * @description ⛔ 不整文件扫描：同文件还有 `projects` 等表的写入（字段名相同、`null` 在那些表合法），
 *              整文件扫描会把合法项目写法判成违规（实测：`project-archive-cascade` 的清单行）。
 *              作用域 = ① 目标为 tasks 的 `putWithSyncBase*` 实参文本；② 其中**裸标识符实参**的
 *              声明值；③ 这些标识符在文件内的字段赋值（`patch.deletedAt = ...`）。
 */
const collectTaskWriteScopes = (source: string): string[] => {
    const scopes: string[] = []
    const recordVars = new Set<string>()
    for (const match of source.matchAll(PUT_CALL_RE)) {
        const call = extractCall(source, match.index! + match[0].length - 1)
        if (!/\bdb\.tasks\b|['"]tasks['"]/.test(call)) continue
        scopes.push(call)
        for (const token of call.matchAll(/([A-Za-z_$][\w$]*)/g)) {
            const name = token[1]!
            if (new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*[:=]`).test(source)) {
                recordVars.add(name)
            }
        }
    }
    for (const name of recordVars) {
        const declRe = new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*(?::[^=\\n;]+)?=(?!=)`, 'g')
        for (const match of source.matchAll(declRe)) {
            scopes.push(readValueSpan(source, match.index! + match[0].length))
        }
        const assignRe = new RegExp(
            `\\b${name}\\.(?:parentTaskId|deletedAt|archivedAt|givenUpAt)\\s*=\\s*(?!=)`,
            'g'
        )
        for (const match of source.matchAll(assignRe)) {
            scopes.push(match[0] + readValueSpan(source, match.index! + match[0].length))
        }
    }
    return scopes
}

/** 唯一写入落点：`taskEntityToRecord`（本地写 + pull 共用） */
const CONVERTER_NAME = 'taskEntityToRecord'

/**
 * 取 `taskEntityToRecord` 函数体（对象字面量 / 块体均适用）文本
 * @description 花括号配对；体内无含花括号的字符串字面量。
 */
const extractConverterBody = (source: string): string | null => {
    const decl = new RegExp(`\\bconst\\s+${CONVERTER_NAME}\\b[^{]*\\{`).exec(source)
    if (!decl) return null
    const start = decl.index + decl[0].length - 1
    let depth = 0
    for (let i = start; i < source.length; i += 1) {
        if (source[i] === '{') depth += 1
        else if (source[i] === '}') {
            depth -= 1
            if (depth === 0) return source.slice(start, i + 1)
        }
    }
    return source.slice(start)
}

/**
 * 唯一写入落点扫描（**无条件**，⛔ 不依赖本文件是否调 `putWithSyncBase`、不做实体豁免）
 * @description 按函数名定位 `taskEntityToRecord`（单一定义点 = `converters/task.ts`），
 *              体内任何索引戳字段的空值写法（属性式 / 赋值式）都必须红。
 */
const scanConverterBody = (file: string, source: string): Violation[] => {
    const body = extractConverterBody(source)
    if (!body) return []
    return scanStampFieldsInText(file, body, collectNullAliases(body), new Set())
}

const scanStampWrites = (file: string, source: string): Violation[] => {
    const aliases = collectNullAliases(source)
    const entityVars = collectEntityVars(source)
    return collectTaskWriteScopes(source).flatMap((scope) =>
        scanStampFieldsInText(file, scope, aliases, entityVars)
    )
}

const scanSources = (sources: Record<string, string>): Violation[] => {
    const violations: Violation[] = []
    for (const [file, source] of Object.entries(sources)) {
        // ② 直接写表（绕过 converter）
        for (const match of source.matchAll(DIRECT_WRITE_RE)) {
            const call = extractCall(source, match.index! + match[0].length - 1)
            violations.push({
                file,
                reason: '直接写 tasks 表（绕过 taskEntityToRecord）',
                snippet: call.slice(0, 120)
            })
        }
        // ① 经 putWithSyncBase* 的 tasks 写入
        let writesTasks = false
        for (const match of source.matchAll(PUT_CALL_RE)) {
            const call = extractCall(source, match.index! + match[0].length - 1)
            const isTaskWrite =
                /['"]tasks['"]/.test(call) ||
                /\bdb\.tasks\b/.test(call) ||
                /this\.db\.tasks\b/.test(call)
            if (!isTaskWrite) continue
            writesTasks = true
            // ③ 手写整行对象字面量（无展开、无 converter）
            if (
                call.includes('{') &&
                !call.includes('...') &&
                !call.includes('taskEntityToRecord(')
            ) {
                violations.push({
                    file,
                    reason: '手写整行 TaskRecord（唯一落点 = taskEntityToRecord）',
                    snippet: call.slice(0, 160)
                })
            }
        }
        // ④ 任务写入表达式的索引戳字段值表达式含空值（含三元 / 变量中转 / 目标属性赋值）
        if (writesTasks) violations.push(...scanStampWrites(file, source))
        // ⑤ 唯一写入落点：`taskEntityToRecord` 体**无条件**扫描（不依赖本文件是否直接写 tasks，零豁免）
        violations.push(...scanConverterBody(file, source))
    }
    return violations
}

// `?raw` 扫描（手法同 `t675-write-point-source-guard`；⛔ 不用 node:fs —— 会把 setTimeout 全局类型染成 Timeout）
const sources = import.meta.glob(
    ['/packages/infrastructure/src/**/*.ts', '!/packages/infrastructure/src/**/__tests__/**'],
    { query: '?raw', import: 'default', eager: true }
) as Record<string, string>

describe('T811 AC8：tasks 写入归一源级守卫', () => {
    it('真实源码零违规', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(50)
        expect(scanSources(sources)).toEqual([])
    })

    it('定位器自检：真实 converter 体非空且含锚点（落点改名 / 重构 ⇒ 本判据必红，不得静默空转）', () => {
        const converterPath = '/packages/infrastructure/src/persistence-local/converters/task.ts'
        const source = sources[converterPath]
        expect(source, '真实 converter 源文件必须被 ?raw 扫到').toBeTruthy()
        const body = extractConverterBody(source!)
        expect(body, 'taskEntityToRecord 定位器不得静默空转（返回空即视为失配）').toBeTruthy()
        expect(body!).toContain('toRecordStamp')
        expect(body!).toContain('deletedAt:')
    })

    it('变异自证：裸 null 写入 ⇒ 必红（合规写法 ⇒ 必绿）', () => {
        const violating = {
            '/fake/repo.ts': `
                await putWithSyncBaseAndEnqueue(this.db, this.db.tasks, 'tasks', {
                    id: 'x', parentTaskId: '', deletedAt: null
                }, 'upsert', now)
            `
        }
        const violatingReasons = scanSources(violating).map((item) => item.reason)
        expect(violatingReasons).toHaveLength(2)
        expect(violatingReasons).toContain('任务写入携带裸 null/undefined 索引字段（非法 IDB 键）')
        expect(violatingReasons).toContain('手写整行 TaskRecord（唯一落点 = taskEntityToRecord）')

        const compliantConverter = {
            '/fake/repo.ts': `
                await putWithSyncBaseAndEnqueue(this.db, this.db.tasks, 'tasks',
                    await taskEntityToRecord(entity, this.currentUserId), 'upsert', entity.updatedAt)
            `
        }
        expect(scanSources(compliantConverter)).toEqual([])

        const compliantRecordRewrite = {
            '/fake/repo.ts': `
                const nextTask = { ...record, archivedAt: '', updatedAt: now }
                await putWithSyncBase(this.db.tasks, nextTask)
            `
        }
        expect(scanSources(compliantRecordRewrite)).toEqual([])

        const bypass = { '/fake/repo.ts': 'await this.db.tasks.put({ id: x, deletedAt: null })' }
        expect(scanSources(bypass)).toHaveLength(1)
        expect(scanSources(bypass)[0]!.reason).toContain('绕过 taskEntityToRecord')
    })

    it('变异自证：三元 / 变量中转 / 目标属性赋值 ⇒ 必红；实体赋值 ⇒ 必绿', () => {
        const ternary = {
            '/fake/cascade.ts': `
                const nextTask = { ...record, archivedAt: action === 'archive' ? now : null }
                await putWithSyncBase(this.db.tasks, nextTask)
            `
        }
        expect(scanSources(ternary).map((item) => item.reason)).toEqual([
            '任务写入携带裸 null/undefined 索引字段（非法 IDB 键）'
        ])

        const multiLineTernary = {
            '/fake/cascade.ts': `
                const nextTask = {
                    ...record,
                    archivedAt: action === 'archive'
                        ? now
                        : null
                }
                await putWithSyncBase(this.db.tasks, nextTask)
            `
        }
        expect(scanSources(multiLineTernary)).toHaveLength(1)

        const assignment = {
            '/fake/repo.ts': `
                const patch = { ...record }
                patch.givenUpAt = null
                await putWithSyncBase(this.db.tasks, patch)
            `
        }
        expect(scanSources(assignment)).toHaveLength(1)

        const alias = {
            '/fake/repo.ts': `
                const emptyStamp = null
                await putWithSyncBase(this.db.tasks, { ...record, deletedAt: emptyStamp })
            `
        }
        expect(scanSources(alias)).toHaveLength(1)

        const ternaryAlias = {
            '/fake/repo.ts': `
                const stamp = action === 'archive' ? now : undefined
                await putWithSyncBase(this.db.tasks, { ...record, archivedAt: stamp })
            `
        }
        expect(scanSources(ternaryAlias)).toHaveLength(1)

        // 唯一豁免：`*Entity` 变量上的赋值（实体层 null 合法，落库前由 converter 归一）
        const entityWrite = {
            '/fake/repo.ts': `
                const entity = await taskRecordToEntity(record)
                entity.deletedAt = null
                await putWithSyncBase(this.db.tasks, await taskEntityToRecord(entity, uid))
            `
        }
        expect(scanSources(entityWrite)).toEqual([])

        // 三元但两分支都是合法戳 ⇒ 绿
        const compliantTernary = {
            '/fake/cascade.ts': `
                const nextTask = { ...record, archivedAt: action === 'archive' ? now : '' }
                await putWithSyncBase(this.db.tasks, nextTask)
            `
        }
        expect(scanSources(compliantTernary)).toEqual([])
    })

    it('变异自证：豁免不得漏进唯一写入落点（`taskEntityToRecord` 体内零豁免）', () => {
        // 同一文件：实体赋值在体内必红（即使目标名带 Entity）
        const leakInConverter = {
            '/fake/repo.ts': `
                export const taskEntityToRecord = async (entity: TaskEntity) => {
                    const taskEntity = { ...entity }
                    taskEntity.deletedAt = null
                    return taskEntity
                }
                await putWithSyncBase(this.db.tasks, taskEntity)
            `
        }
        const reasons = scanSources(leakInConverter).map((item) => item.reason)
        expect(reasons).toContain('任务写入携带裸 null/undefined 索引字段（非法 IDB 键）')

        // 合规 converter 体（空值归一为 `''`）⇒ 绿
        const compliantConverterBody = {
            '/fake/repo.ts': `
                export const taskEntityToRecord = async (entity: TaskEntity) => ({
                    deletedAt: entity.deletedAt ?? ''
                })
                await putWithSyncBase(this.db.tasks, taskEntityToRecord(entity))
            `
        }
        expect(scanSources(compliantConverterBody)).toEqual([])

        // ⑤ 门控回归：文件**不**写 tasks（如 `converters/task.ts`）时 converter 体仍必须被扫
        const converterOnlyNoWrite = {
            '/fake/converters/task.ts': `
                export const taskEntityToRecord = async (entity: TaskEntity) => ({
                    parentTaskId: entity.parentTaskId ?? '',
                    deletedAt: null
                })
            `
        }
        const bodyOnlyReasons = scanSources(converterOnlyNoWrite).map((item) => item.reason)
        expect(bodyOnlyReasons).toContain('任务写入携带裸 null/undefined 索引字段（非法 IDB 键）')
    })
})