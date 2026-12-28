// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import {
    EMPTY_SEARCH_QUERY,
    parseSearchQuery,
    serializeSearchQuery,
    type SearchQueryState
} from '../search-query'
import { isSearchSortField, SEARCH_SORT_FIELDS } from '../search-sort'
import {
    addSavedSearch,
    readSavedSearches,
    SAVED_SEARCH_STORAGE_KEY,
    type SavedSearchStorage
} from '../saved-search'
import { useSavedSearch } from '../use-saved-search'

/**
 * T884-05/06 AC3 createdAt 纳入 URL 白名单与常用搜索（含旧数据回退默认）
 */

const makeQuery = (overrides: Partial<SearchQueryState> = {}): SearchQueryState => ({
    ...EMPTY_SEARCH_QUERY,
    ...overrides
})

const makeMemoryStorage = (): SavedSearchStorage & { data: Record<string, string> } => {
    const data: Record<string, string> = {}
    return {
        data,
        getItem: (key: string) => data[key] ?? null,
        setItem: (key: string, value: string) => {
            data[key] = value
        }
    }
}

beforeEach(() => {
    localStorage.clear()
})

describe('T884-05 createdAt 纳入 URL 编解码白名单', () => {
    it('parseSearchQuery 接受 sort=createdAt:desc / asc', () => {
        expect(parseSearchQuery({ q: '找', sort: 'createdAt:desc' }).sort).toEqual({
            field: 'createdAt',
            order: 'desc'
        })
        expect(parseSearchQuery({ q: '找', sort: 'createdAt:asc' }).sort).toEqual({
            field: 'createdAt',
            order: 'asc'
        })
    })

    it('serialize → parse 往返等价（createdAt 升降）', () => {
        for (const order of ['desc', 'asc'] as const) {
            const state = makeQuery({
                keyword: '找',
                sort: { field: 'createdAt', order }
            })
            const url = serializeSearchQuery(state)
            expect(url.sort).toBe(`createdAt:${order}`)
            expect(parseSearchQuery(url)).toEqual(state)
        }
    })

    it('非法排序字段 / 方向按既有白名单忽略（回默认）', () => {
        expect(parseSearchQuery({ sort: 'createdAt:sideways' }).sort).toBeUndefined()
        expect(parseSearchQuery({ sort: 'createdAt' }).sort).toBeUndefined()
        expect(parseSearchQuery({ sort: 'bogus:desc' }).sort).toBeUndefined()
        expect(parseSearchQuery({ sort: 'createdAt:desc' }).sort).toBeDefined()
    })

    it('排序字段白名单共六档且含 createdAt', () => {
        expect(SEARCH_SORT_FIELDS).toEqual([
            'relevance',
            'updatedAt',
            'createdAt',
            'dueAt',
            'priority',
            'name'
        ])
        expect(isSearchSortField('createdAt')).toBe(true)
    })
})

describe('T884-06 createdAt 纳入常用搜索', () => {
    it('保存 / 回读非默认 createdAt 排序', () => {
        const storage = makeMemoryStorage()
        const list = addSavedSearch(
            {
                name: '最新创建',
                query: makeQuery({
                    keyword: '报告',
                    sort: { field: 'createdAt', order: 'asc' }
                })
            },
            storage
        )
        expect(list).toHaveLength(1)
        expect(list[0]!.query.sort).toEqual({ field: 'createdAt', order: 'asc' })
        expect(readSavedSearches(storage)[0]!.query.sort).toEqual({
            field: 'createdAt',
            order: 'asc'
        })
    })

    it('非法 sort 被清洗；旧保存搜索缺 sort 回退默认（不报错、不抛错）', () => {
        const storage = makeMemoryStorage()
        storage.data[SAVED_SEARCH_STORAGE_KEY] = JSON.stringify([
            {
                id: 'legacy',
                name: '旧条目',
                query: { keyword: '旧' },
                createdAt: '2025-01-01T00:00:00.000Z'
            },
            {
                id: 'invalid',
                name: '非法排序',
                query: { keyword: '新', sort: { field: 'createdAt', order: 'bad' } },
                createdAt: '2025-01-01T00:00:00.000Z'
            },
            {
                id: 'valid',
                name: '新条目',
                query: { keyword: '新', sort: { field: 'createdAt', order: 'desc' } },
                createdAt: '2025-01-01T00:00:00.000Z'
            }
        ])
        const list = readSavedSearches(storage)
        expect(list[0]!.query.sort).toBeUndefined()
        expect(list[1]!.query.sort).toBeUndefined()
        expect(list[2]!.query.sort).toEqual({ field: 'createdAt', order: 'desc' })
    })

    it('useSavedSearch 保存含 createdAt 并可回读；应用后引擎状态由 applyQuery 覆盖', () => {
        const { savedSearches, add } = useSavedSearch()
        expect(
            add(
                '创建时间升序',
                makeQuery({
                    keyword: '找',
                    sort: { field: 'createdAt', order: 'asc' }
                })
            )
        ).toBe('ok')
        expect(savedSearches.value[0]!.query.sort).toEqual({
            field: 'createdAt',
            order: 'asc'
        })
        const reloaded = useSavedSearch()
        expect(reloaded.savedSearches.value[0]!.query.sort).toEqual({
            field: 'createdAt',
            order: 'asc'
        })
    })
})