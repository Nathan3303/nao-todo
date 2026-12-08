import { describe, expect, it } from 'vite-plus/test'
import { collectModuleUsages } from '../../../scripts/lib/collect-module-usages.mjs'

/**
 * `#432` D1：动态说明符的**插值标记**（collector 层）
 * @description `TemplateExpression`（含 `${…}`）无法静态判定 ⇒ `interpolated: true`；
 *              无插值模板 / 字符串 ⇒ `false`（仍按静态说明符判）。
 *              守卫层据此 fail-closed（见 `guard-layer-boundaries.test.ts`）。
 *
 * 反引号用 `String.fromCharCode(96)` 拼：避免本文件源码出现「import( + 反引号」，
 * 被 kernel 守卫（`#426 G2` fail-closed）静态扫成真实动态说明符。
 */
describe('#432 D1：插值标记（collect-module-usages）', () => {
    const TICK = String.fromCharCode(96)
    const tpl = (inner: string) => TICK + inner + TICK

    it('TemplateExpression（import / require）⇒ interpolated true，specifier 保留原文片段', () => {
        const source = [
            'const load = async (base: string) => {',
            `    return import(${tpl('${base}/@nao-todo/infrastructure/x')})`,
            '}',
            `const r = require(${tpl('./${name}')})`,
            ''
        ].join('\n')
        const usages = collectModuleUsages(source)
        expect(usages.map((usage) => usage.interpolated)).toEqual([true, true])
        expect(usages[0]?.specifier).toContain('${base}')
        expect(usages[1]?.specifier).toBe('./${name}')
    })

    it('无插值模板 / 字符串 / import= ⇒ interpolated false（静态说明符）', () => {
        const source = [
            "import { a } from './a'",
            `export const b = () => import(${tpl('./b')})`,
            "const c = require('./c')",
            "import d = require('./d')",
            ''
        ].join('\n')
        expect(
            collectModuleUsages(source).map((usage) => [usage.specifier, usage.interpolated])
        ).toEqual([
            ['./a', false],
            ['./b', false],
            ['./c', false],
            ['./d', false]
        ])
    })
})