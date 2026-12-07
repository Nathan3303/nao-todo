import { describe, expect, it } from 'vite-plus/test'
import { sameWireValue, syncPayloadMatchesServer } from '../sync-normalize'

/**
 * T854 / P3a C1：wire 判等 —— `'none'` 只属 `remindRepeat`（AC11 ④ / ⑤）
 *
 * 缺陷（DEF）：旧 `isEmptySyncSentinel` 把**任意字符串** `'none'`（大小写不敏感）当空
 * ⇒ `name:'none'` × `name:''` 判等 ⇒ 伪 stale ⇒ 真实冲突被当 applied（本地名不落库）。
 * 收敛：canonical `valuesEqual` 不含 `'none'`；只在 `remindRepeat` 字段做 `'none'` ⇄ `''`/`null` 归一。
 */
describe('T854 C1：syncPayloadMatchesServer wire 判等', () => {
    it("缺陷：name:'none' × '' ⇒ 不等", () => {
        expect(syncPayloadMatchesServer({ name: 'none' }, { name: '' })).toBe(false)
        expect(syncPayloadMatchesServer({ name: 'NONE' }, { name: '' })).toBe(false)
        expect(sameWireValue('none', '', 'name')).toBe(false)
    })

    it("保真：remindRepeat:'none' × '' / null ⇒ 判等", () => {
        expect(syncPayloadMatchesServer({ remindRepeat: 'none' }, { remindRepeat: '' })).toBe(true)
        expect(syncPayloadMatchesServer({ remindRepeat: 'none' }, { remindRepeat: null })).toBe(
            true
        )
        expect(sameWireValue('none', '', 'remindRepeat')).toBe(true)
        expect(sameWireValue(null, 'none', 'remindRepeat')).toBe(true)
    })

    it('归一不外溢：其它字段的 "none" 仍按业务值比较', () => {
        expect(syncPayloadMatchesServer({ remindAt: 'none' }, { remindAt: '' })).toBe(false)
        expect(syncPayloadMatchesServer({ remindRepeat: 'none' }, { remindRepeat: 'daily' })).toBe(
            false
        )
    })

    it('0 / false 不算空（wire 判等同样走 canonical）', () => {
        expect(sameWireValue(0, null)).toBe(false)
        expect(sameWireValue(false, '')).toBe(false)
        expect(syncPayloadMatchesServer({ sortId: 0 }, { sortId: null })).toBe(false)
    })
})