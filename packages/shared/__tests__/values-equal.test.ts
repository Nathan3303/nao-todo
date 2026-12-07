import { describe, expect, it } from 'vite-plus/test'
import { isAbsentValue, valuesEqual } from '@nao-todo/kernel'

/**
 * T854 / P3a C1：kernel 判等边界表（AC11 ④ · spec §4.2 用例 1）
 *
 * 口径（唯一 canonical）：空值集合 = `null` | `undefined` | `''` | `[]`；
 * ⛔ `'none'` 不属 canonical（只属 `remindRepeat` 的 wire 归一）；⛔ `0` / `false` 不算空。
 * 落点说明：`guard:kernel` 把 `packages/kernel/src` **全部**源文件计入行数预算（含 `__tests__`），
 * 故用例与其它守卫夹具同住 `packages/shared/__tests__/`（spec §4.2 允许），不占内核行数。
 */
describe('T854 C1：kernel valuesEqual / isAbsentValue 边界', () => {
    it('空值集合两两互等', () => {
        const absent = [null, undefined, '', []]
        for (const a of absent) {
            for (const b of absent) expect(valuesEqual(a, b)).toBe(true)
            expect(isAbsentValue(a)).toBe(true)
        }
    })

    it('0 / false 不是空值', () => {
        expect(isAbsentValue(0)).toBe(false)
        expect(isAbsentValue(false)).toBe(false)
        expect(valuesEqual(0, null)).toBe(false)
        expect(valuesEqual(false, '')).toBe(false)
        expect(valuesEqual(0, false)).toBe(false)
    })

    it("'none' 不属 canonical（⛔ 不当作任意字段的空值）", () => {
        expect(isAbsentValue('none')).toBe(false)
        expect(valuesEqual('none', '')).toBe(false)
        expect(valuesEqual('none', null)).toBe(false)
        expect(valuesEqual('NONE', '')).toBe(false)
    })

    it('对象 / 数组按 JSON 深比较；循环引用 ⇒ 不等', () => {
        expect(valuesEqual({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBe(true)
        expect(valuesEqual({ a: 1 }, { a: 2 })).toBe(false)
        expect(valuesEqual([], ['a'])).toBe(false)
        const cyclicA: Record<string, unknown> = {}
        cyclicA.self = cyclicA
        const cyclicB: Record<string, unknown> = {}
        cyclicB.self = cyclicB
        expect(valuesEqual(cyclicA, cyclicB)).toBe(false)
    })
})