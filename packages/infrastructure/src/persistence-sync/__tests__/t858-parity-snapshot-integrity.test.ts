// @vitest-environment node
import { describe, expect, it } from 'vite-plus/test'

/**
 * T858 / R-C —— parity 快照**自足性**静态断言
 *
 * 目的：让「快照指向新实现」的绕过不可能发生。`legacy-field-merge.ts` 必须是
 * `07a171d7` 的**自足冻结快照**：不 import 现行 `field-merge` / domain 策略 /
 * infrastructure 模块，只允许 kernel `valuesEqual`；且自带旧版 B5 谓词与忽略集。
 *
 * ⛔ 本用例只读源码文本，不执行快照逻辑；行为一致性由 `t855-field-merge-parity` 负责。
 * ⛔ 不用 `node:fs`（会把 `setTimeout` 全局类型染成 `Timeout`）—— 同 `t697` / `t811` 用 `?raw`。
 */

const FIXTURE_PATH =
    '/packages/infrastructure/src/persistence-sync/__tests__/fixtures/legacy-field-merge.ts'
const sources = import.meta.glob(
    '/packages/infrastructure/src/persistence-sync/__tests__/fixtures/legacy-field-merge.ts',
    { query: '?raw', import: 'default', eager: true }
) as Record<string, string>
const source = sources[FIXTURE_PATH] ?? ''

describe('T858 / parity 快照自足性（静态源码断言）', () => {
    it('快照源文件被 ?raw 扫到（防空转）', () => {
        expect(source, `未找到 ${FIXTURE_PATH}`).toBeTruthy()
    })

    it('不 import 现行 field-merge（相对路径两种写法都不允许）', () => {
        expect(source).not.toContain("from '../field-merge'")
        expect(source).not.toContain("from './field-merge'")
        expect(source).not.toMatch(/from\s+['"](?:\.\.?\/)+field-merge['"]/)
    })

    it('不 import 现行 domain 策略 / infrastructure / sync-normalize', () => {
        expect(source).not.toContain('@nao-todo/domain-task')
        expect(source).not.toContain('@nao-todo/infrastructure')
        expect(source).not.toContain('sync-normalize')
        expect(source).not.toContain('persistence-local')
    })

    it('不引用现行实现名（快照只能导出 legacyMergeBusinessFields）', () => {
        expect(source).not.toContain('mergeBusinessFields')
        expect(source).toContain('legacyMergeBusinessFields')
    })

    it('自带旧版 B5 谓词与忽略集（正向控制，防空文件 / 删依赖绕过）', () => {
        expect(source).toMatch(/export const isAbsentStamp/)
        expect(source).toContain("value === null || value === '' || value === void 0")
        expect(source).toMatch(/const SYNC_COMPARE_IGNORED_FIELDS/)
    })

    it('唯一外部依赖 = kernel valuesEqual', () => {
        const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
        expect(specifiers).toEqual(['@nao-todo/kernel'])
    })
})