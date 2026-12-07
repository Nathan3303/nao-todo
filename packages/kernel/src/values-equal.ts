/**
 * 业务值判等（唯一口径 · `DEF-135` / `R-1` / `T854`）
 *
 * @description 空值集合 = `null` | `undefined` | `''` | `[]`（⛔ 不含 `'none'`；
 *              ⛔ `0` / `false` 不算空）；数组 / 对象按 JSON 深比较，循环引用
 *              （`JSON.stringify` 抛错）⇒ 不等。三层共用（领域判定 / 基础设施合并与记账 /
 *              展示 diff）——⛔ 禁第二套口径。
 */
export const isAbsentValue = (value: unknown): boolean =>
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)

/** 业务值等价：空值集合先归一（`null` ≡ `undefined` ≡ `''` ≡ `[]`），其余按 JSON 深比较 */
export const valuesEqual = (a: unknown, b: unknown): boolean => {
    if (a === b) return true
    const aAbsent = isAbsentValue(a)
    const bAbsent = isAbsentValue(b)
    if (aAbsent || bAbsent) return aAbsent && bAbsent
    if (typeof a !== 'object' || typeof b !== 'object') return false
    try {
        return JSON.stringify(a) === JSON.stringify(b)
    } catch {
        return false
    }
}