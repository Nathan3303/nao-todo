import { describe, expect, it } from 'vite-plus/test'
import { isAbsentStamp, isTombstoned } from '../policies'

/**
 * T855 / B5 —— 墓碑谓词（唯一来源 = domain；infra 只 re-export）
 * @description `deletedAt` 有值 ⇒ 墓碑；`null` / `''` / `undefined` 均视为不存在。
 */

describe('T855 / B5 墓碑谓词', () => {
    it('isAbsentStamp：null / "" / undefined ⇒ true', () => {
        expect(isAbsentStamp(null)).toBe(true)
        expect(isAbsentStamp('')).toBe(true)
        expect(isAbsentStamp(undefined)).toBe(true)
    })

    it('isAbsentStamp：非空时间戳 / 0 / false ⇒ false（不是合法空值）', () => {
        expect(isAbsentStamp('2026-12-04T00:00:00.000Z')).toBe(false)
        expect(isAbsentStamp(0)).toBe(false)
        expect(isAbsentStamp(false)).toBe(false)
    })

    it('isTombstoned = !isAbsentStamp(deletedAt)', () => {
        expect(isTombstoned({ deletedAt: null })).toBe(false)
        expect(isTombstoned({ deletedAt: '' })).toBe(false)
        expect(isTombstoned({ deletedAt: undefined })).toBe(false)
        expect(isTombstoned({})).toBe(false)
        expect(isTombstoned({ deletedAt: '2026-12-04T00:00:00.000Z' })).toBe(true)
    })
})