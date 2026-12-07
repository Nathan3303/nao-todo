/**
 * 同步边界判等 **re-export**（`DEF-135` / `R-1` / `T854` P3a C1）
 *
 * @description 唯一实现已上移 `@nao-todo/kernel`（`packages/kernel/src/values-equal.ts`）：
 *              空值集合 = `null` ≡ `undefined` ≡ `''` ≡ `[]`（⛔ 不含 `'none'`，
 *              ⛔ `0` / `false` 不算空），数组 / 对象按 JSON 深比较，循环引用 ⇒ 不等。
 *              本文件只为保持既有 import 路径不断；⛔ 不得在此再写实现（AC11 ①）。
 */
export { isAbsentValue, valuesEqual } from '@nao-todo/kernel'