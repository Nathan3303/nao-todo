/**
 * 标签集合合并判定（B3 · 纯业务规则）
 *
 * @description 结果 = `(L ∪ R) − 我删的 − 对方删的`；按值去重；顺序 = 我的相对顺序在前，
 *              对方**新增**项按对方顺序追加（确定性 ⇒ 幂等）。元素级删除按存在性判定，
 *              不做元素级冲突（并集恒有定义）。无基准 ⇒ 保守冲突（整组取 winner）。
 *              纯函数：无 IO / 无日志 / 无 `Date.now()` / 零 infrastructure import。
 *
 * @see docs/reports/2026-12-04-p3a-sync-policy-spec.md §一 B3
 */

import { valuesEqual } from '@nao-todo/kernel'
import { hasOwn, type FieldDecision, type MergeWinner, type ValuesEqual } from './field-merge'

const toTagList = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export const mergeTagSet = (input: {
    base: Record<string, unknown> | undefined
    remote: Record<string, unknown>
    local: Record<string, unknown>
    winner: MergeWinner
    equals?: ValuesEqual
}): FieldDecision => {
    const equals = input.equals ?? valuesEqual
    const remoteTags = toTagList(input.remote.tags)
    const localTags = toTagList(input.local.tags)
    if (equals(remoteTags, localTags)) return { value: localTags, conflict: false }
    if (!input.base || !hasOwn(input.base, 'tags')) {
        return {
            value: input.winner === 'remote' ? remoteTags : localTags,
            conflict: true
        }
    }
    const baseTags = toTagList(input.base.tags)
    const remoteSet = new Set(remoteTags.map((tag) => String(tag)))
    const localSet = new Set(localTags.map((tag) => String(tag)))
    // 两侧各自的「删除集」：基准里有、本侧已无 ⇒ 该元素被本侧删除（删除不复活）
    const deleted = new Set<string>()
    for (const tag of baseTags) {
        const key = String(tag)
        if (!localSet.has(key) || !remoteSet.has(key)) deleted.add(key)
    }
    const merged: unknown[] = []
    const seen = new Set<string>()
    for (const tag of [...localTags, ...remoteTags]) {
        const key = String(tag)
        if (deleted.has(key) || seen.has(key)) continue
        seen.add(key)
        merged.push(tag)
    }
    return { value: merged, conflict: false }
}