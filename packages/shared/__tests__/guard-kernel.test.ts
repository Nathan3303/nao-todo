/// <reference types="node" />
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import {
    collectExportNames,
    MAX_EXPORTS,
    MAX_LINES,
    runKernelGuard
} from '../../../scripts/guard-kernel.mjs'

/**
 * 内核守卫夹具（T846 · Issue #421 · PRD AC6 / AC12）
 *
 * 落点：`vp test` 的 include 只覆盖 `packages/**` 与 `apps/**`，故与 `release-versions` /
 * `layer-boundaries` 同住 `packages/shared/__tests__/`（`scripts/**` 不会被跑到）。
 *
 * 分工：`scripts/guard-kernel.mjs` 是唯一事实来源，这里只造 fixture 调它（⛔ 不复制判断逻辑）。
 */

const tempDirs: string[] = []
afterEach(() => {
    while (tempDirs.length > 0) rmSync(String(tempDirs.pop()), { recursive: true, force: true })
})

const KERNEL_PKG = {
    name: '@nao-todo/kernel',
    private: true,
    type: 'module',
    main: 'src/index.ts',
    dependencies: {}
}

/** 造一个临时仓（kernel 包 + 可选 shared / 其它包） */
const makeRoot = (options: {
    kernelPkg?: unknown
    kernelFiles?: Record<string, string>
    otherFiles?: Record<string, string>
}) => {
    const root = mkdtempSync(join(tmpdir(), 'kernel-guard-'))
    tempDirs.push(root)
    const write = (rel: string, content: string) => {
        const abs = join(root, rel)
        mkdirSync(dirname(abs), { recursive: true })
        writeFileSync(abs, content)
    }
    write('packages/kernel/package.json', JSON.stringify(options.kernelPkg ?? KERNEL_PKG, null, 4))
    for (const [rel, content] of Object.entries(options.kernelFiles ?? {})) {
        write(`packages/kernel/src/${rel}`, content)
    }
    for (const [rel, content] of Object.entries(options.otherFiles ?? {})) write(rel, content)
    return root
}

const SMALL_KERNEL = {
    'index.ts':
        "export type * from './pagination'\r\nexport type { NullableString } from './nullable'\r\n",
    'pagination.ts':
        'export type Pagination = { total: number; page: number; limit: number; maxPage: number }\r\n',
    'nullable.ts': 'export type NullableString = string | null\r\n'
}

describe('ok 基线（零依赖 / 体积 / 单入口 / shared 干净）', () => {
    it('最小合规 kernel ⇒ 绿，且给出文件/行/导出统计', () => {
        const root = makeRoot({ kernelFiles: SMALL_KERNEL })
        const result = runKernelGuard({ root })
        expect(result.violations).toEqual([])
        expect(result.ok).toBe(true)
        expect(result.stats.files).toBe(3)
        expect(result.stats.exports).toBe(2)
        expect(result.stats.lines).toBeGreaterThan(0)
    })
})

describe('判据 1：零依赖', () => {
    it('dependencies 非空 ⇒ 红', () => {
        const root = makeRoot({
            kernelPkg: { ...KERNEL_PKG, dependencies: { '@nao-todo/shared': 'workspace:*' } },
            kernelFiles: SMALL_KERNEL
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('kernel 必须零依赖')
    })

    it('声明 peerDependencies / devDependencies ⇒ 红', () => {
        const root = makeRoot({
            kernelPkg: { ...KERNEL_PKG, peerDependencies: { vue: '^3' } },
            kernelFiles: SMALL_KERNEL
        })
        expect(runKernelGuard({ root }).violations.join('\n')).toContain(
            '不得声明 peerDependencies'
        )
    })

    it('非 private / 非单入口 / 声明 exports ⇒ 红', () => {
        const root = makeRoot({
            kernelPkg: {
                ...KERNEL_PKG,
                private: false,
                main: 'src/other.ts',
                exports: { '.': './src/index.ts' }
            },
            kernelFiles: SMALL_KERNEL
        })
        const text = runKernelGuard({ root }).violations.join('\n')
        expect(text).toContain('必须 private: true')
        expect(text).toContain('main 必须为 src/index.ts')
        expect(text).toContain('不得声明 exports')
    })
})

describe('判据 2/3：导出数与行数', () => {
    it(`导出 > ${MAX_EXPORTS} ⇒ 红`, () => {
        const many = Array.from({ length: MAX_EXPORTS + 1 }, (_, i) => `export type T${i} = string`)
        const root = makeRoot({ kernelFiles: { 'index.ts': many.join('\r\n') + '\r\n' } })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            `导出数超上限：${MAX_EXPORTS + 1} > ${MAX_EXPORTS}`
        )
    })

    it(`行数 > ${MAX_LINES} ⇒ 红`, () => {
        const filler = Array.from({ length: MAX_LINES }, (_, i) => `// filler ${i}`)
        const root = makeRoot({
            kernelFiles: { 'index.ts': filler.join('\r\n') + '\r\nexport type A = string\r\n' }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('行数超上限')
    })

    it('导出统计识破 `export { A, B }` 与 `export *`（星号按被导出文件自身声明计）', () => {
        expect(collectExportNames('export { type A, B }\r\n')).toEqual(['A', 'B'])
        expect(collectExportNames('export type * from "./x"\r\n')).toEqual([])
    })
})

describe('判据 4：全仓禁深路径导入', () => {
    it('`@nao-todo/kernel/src/...` ⇒ 红', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/deep.ts':
                    "import type { Pagination } from '@nao-todo/kernel/src/pagination'\r\n"
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('kernel 禁深路径导入：apps/web/src/deep.ts')
    })

    it('根入口 `@nao-todo/kernel` ⇒ 不红', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/ok.ts': "import type { Pagination } from '@nao-todo/kernel'\r\n"
            }
        })
        expect(runKernelGuard({ root }).violations).toEqual([])
    })
})

describe('判据 5：反向依赖 / shared 不得长回内核符号', () => {
    it('kernel 内 import `@nao-todo/*` ⇒ 红', () => {
        const root = makeRoot({
            kernelFiles: {
                ...SMALL_KERNEL,
                'index.ts': "import type { X } from '@nao-todo/shared'\r\nexport type A = X\r\n"
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('kernel 反向依赖')
    })

    it('shared 再定义内核符号（如 `export type Pagination`）⇒ 红', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'packages/shared/types/legacy.ts': 'export type Pagination = { total: number }\r\n'
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('shared 不得再定义内核符号')
    })

    it('shared 把 kernel 再导出成 shim ⇒ 红', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'packages/shared/types/index.ts': "export type * from '@nao-todo/kernel'\r\n"
            }
        })
        expect(runKernelGuard({ root }).violations.join('\n')).toContain(
            '不得把 kernel 再导出成 shim'
        )
    })
})