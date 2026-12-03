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
 *  ③ 传入**手写整行对象字面量**（`{` 且无 `...` 展开、无 `taskEntityToRecord(`）视为绕过。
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

const NULL_STAMP_RE = /\b(parentTaskId|deletedAt|archivedAt|givenUpAt)\s*:\s*(null|undefined)\b/
const DIRECT_WRITE_RE = /\.tasks\.(?:put|bulkPut|add)\s*\(/g
const PUT_CALL_RE = /\bputWithSyncBase(?:AndEnqueue)?\(/g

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
        // ② 任务写入文件内**任何**裸空值字面量（含先构造 `nextTask` 再传入的路径）
        const bareStamp = source.match(NULL_STAMP_RE)
        if (writesTasks && bareStamp) {
            violations.push({
                file,
                reason: '任务写入携带裸 null/undefined 索引字段（非法 IDB 键）',
                snippet: bareStamp[0].slice(0, 160)
            })
        }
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
})