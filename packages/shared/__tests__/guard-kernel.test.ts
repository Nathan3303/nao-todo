/// <reference types="node" />
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import {
    collectExportNames,
    collectSpecifiers,
    countLines,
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

    it('行数边界（ADR 修订值 250）：恰好 250 行 ⇒ 绿 / 251 行 ⇒ 红', () => {
        expect(MAX_LINES).toBe(250)
        const makeLines = (count: number) =>
            Array.from({ length: count }, (_, i) => `// filler ${i}`).join('\r\n') + '\r\n'
        const atLimit = makeRoot({ kernelFiles: { 'index.ts': makeLines(250) } })
        expect(runKernelGuard({ root: atLimit }).violations).toEqual([])
        const overLimit = makeRoot({ kernelFiles: { 'index.ts': makeLines(251) } })
        const result = runKernelGuard({ root: overLimit })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('行数超上限：251 > 250')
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

describe('F1：深路径四形态（from / 动态 / 副作用 / require）', () => {
    const cases: [string, string][] = [
        ['from', "import type { Go } from '@nao-todo/kernel/src/golang'\r\n"],
        ['dynamic', "export const p = () => import('@nao-todo/kernel/src/golang')\r\n"],
        ['side-effect', "import '@nao-todo/kernel/src/effects'\r\n"],
        ['require', "const m = require('@nao-todo/kernel/src/golang')\r\n"]
    ]
    for (const [label, content] of cases) {
        it(`${label} 形态的深路径 ⇒ 红`, () => {
            const root = makeRoot({
                kernelFiles: SMALL_KERNEL,
                otherFiles: { 'apps/web/src/probe.ts': content }
            })
            const result = runKernelGuard({ root })
            expect(result.ok).toBe(false)
            expect(result.violations.join('\n')).toContain(
                'kernel 禁深路径导入：apps/web/src/probe.ts'
            )
        })
    }

    it('反例：根入口 `@nao-todo/kernel`（四种形态）⇒ 绿', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/ok.ts': [
                    "import type { Pagination } from '@nao-todo/kernel'\r",
                    "export const d = () => import('@nao-todo/kernel')\r",
                    "import '@nao-todo/kernel'\r",
                    "const r = require('@nao-todo/kernel')\r",
                    ''
                ].join('\n')
            }
        })
        expect(runKernelGuard({ root }).violations).toEqual([])
    })

    it('collectSpecifiers 能取到四种形态（防止判定退化）', () => {
        const source = [
            "import { A } from 'a'",
            "const b = () => import('b')",
            "import 'c'",
            "const d = require('d')",
            ''
        ].join('\n')
        expect(
            collectSpecifiers(source)
                .map((item) => item.specifier)
                .sort()
        ).toEqual(['a', 'b', 'c', 'd'])
    })
})

describe('#426 G1：注释里的深路径说明文字不得误红（先掩码注释）', () => {
    it('collectSpecifiers 不把注释里的 import 当真实说明符', () => {
        const source = [
            "// import { Go } from '@nao-todo/kernel/src/golang'",
            "/* export * from '@nao-todo/kernel/src/golang' */",
            "import type { Pagination } from '@nao-todo/kernel'",
            ''
        ].join('\n')
        expect(collectSpecifiers(source).map((item) => item.specifier)).toEqual([
            '@nao-todo/kernel'
        ])
    })

    it('仓扫：只有注释里的深路径 ⇒ 绿（不命中）', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/comment-only.ts':
                    "// import { Go } from '@nao-todo/kernel/src/golang'\n/* import('@nao-todo/kernel/src/golang') */\nexport const ok = 1\n"
            }
        })
        expect(runKernelGuard({ root }).violations).toEqual([])
    })

    it('真实越界与注释共存 ⇒ 仍红（掩码不得吞掉后续代码）', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/mixed.ts': [
                    "// import { Go } from '@nao-todo/kernel/src/golang'",
                    "import type { Pagination } from '@nao-todo/kernel/src/pagination'",
                    ''
                ].join('\n')
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('kernel 禁深路径导入：apps/web/src/mixed.ts')
    })

    it('空扫描（0 个源文件）⇒ 红（不得空转）', () => {
        const root = makeRoot({ kernelPkg: KERNEL_PKG })
        expect(runKernelGuard({ root }).violations.join('\n')).toContain('0 个源文件')
    })
})

describe('#426 G2：模板字面量动态说明符（无插值按静态判 / 含插值 fail-closed）', () => {
    it('无插值模板字面量的深路径 ⇒ 红（命中）', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/tpl.ts':
                    'export const load = () => import(`@nao-todo/kernel/src/golang`)\n'
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('kernel 禁深路径导入：apps/web/src/tpl.ts')
    })

    it('无插值模板字面量的根入口 ⇒ 绿（不命中）', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/tpl-ok.ts': 'export const load = () => import(`@nao-todo/kernel`)\n'
            }
        })
        expect(runKernelGuard({ root }).violations).toEqual([])
    })

    it('含 `${}` 插值 ⇒ 红（fail-closed，不得静默通过）', () => {
        const root = makeRoot({
            kernelFiles: SMALL_KERNEL,
            otherFiles: {
                'apps/web/src/tpl-dyn.ts': [
                    "const base = 'golang'",
                    'export const load = () => import(`@nao-todo/kernel/src/${base}`)',
                    ''
                ].join('\n')
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            '动态说明符无法静态校验：apps/web/src/tpl-dyn.ts'
        )
    })

    it('空扫描（0 个源文件）⇒ 红（不得空转）', () => {
        const root = makeRoot({ kernelPkg: KERNEL_PKG })
        expect(runKernelGuard({ root }).violations.join('\n')).toContain('0 个源文件')
    })
})

describe('F2：shared 再导出 kernel 的四形态（`export *` / `* as ns` / `{…}` / `type {…}`）', () => {
    const cases: [string, string][] = [
        ['export *', "export * from '@nao-todo/kernel'\r\n"],
        ['export * as ns', "export * as kernel from '@nao-todo/kernel'\r\n"],
        ['export {…}', "export { Go } from '@nao-todo/kernel'\r\n"],
        ['export type {…}', "export type { Go, Pagination } from '@nao-todo/kernel'\r\n"]
    ]
    for (const [label, content] of cases) {
        it(`${label} ⇒ 红`, () => {
            const root = makeRoot({
                kernelFiles: SMALL_KERNEL,
                otherFiles: { 'packages/shared/types/shim.ts': content }
            })
            const result = runKernelGuard({ root })
            expect(result.ok).toBe(false)
            expect(result.violations.join('\n')).toContain('shared 不得把 kernel 再导出成 shim')
        })
    }

    it('反例：kernel 自身的相对再导出 ⇒ 绿（包内合法）', () => {
        const root = makeRoot({
            kernelFiles: {
                'index.ts': [
                    "export * from './pagination'\r",
                    "export { NullableString } from './nullable'\r",
                    ''
                ].join('\n'),
                'pagination.ts': 'export type Pagination = { total: number }\r\n',
                'nullable.ts': 'export type NullableString = string | null\r\n'
            }
        })
        expect(runKernelGuard({ root }).violations).toEqual([])
    })
})

describe('F3：kernel 依赖按**解析后路径**判定（相对路径也逃不掉）', () => {
    it("`export * from '../../shared/types'` ⇒ 红（越出 src）", () => {
        const root = makeRoot({
            kernelFiles: {
                'index.ts': "export * from '../../shared/types'\r\n",
                'pagination.ts': 'export type Pagination = { total: number }\r\n'
            }
        })
        const result = runKernelGuard({ root })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            'kernel 越出 src：packages/kernel/src/index.ts'
        )
    })

    it('`../pagination`（越出 src 一级）⇒ 红', () => {
        const root = makeRoot({
            kernelFiles: { 'index.ts': "export type { A } from '../pagination'\r\n" }
        })
        expect(runKernelGuard({ root }).violations.join('\n')).toContain('kernel 越出 src')
    })

    it('`./golang`（src 内）⇒ 绿；裸说明符 ⇒ 红（外部依赖）', () => {
        const okRoot = makeRoot({
            kernelFiles: {
                'index.ts': "export type { Go } from './golang'\r\n",
                'golang.ts': 'export type Go = unknown\r\n'
            }
        })
        expect(runKernelGuard({ root: okRoot }).violations).toEqual([])

        const badRoot = makeRoot({ kernelFiles: { 'index.ts': "export * from 'dayjs'\r\n" } })
        expect(runKernelGuard({ root: badRoot }).violations.join('\n')).toContain('kernel 外部依赖')
    })
})

describe('行数口径 = 逻辑行数（换行数 + 末行无换行时补 1）', () => {
    it('尾换行 / 无尾换行 / 空串（改前 2/1/0 → 改后 2/2/0）', () => {
        expect(countLines('a\r\nb\r\n')).toBe(2)
        expect(countLines('a\r\nb')).toBe(2)
        expect(countLines('')).toBe(0)
    })

    it('单行无换行文件 ⇒ 1 行（不是 0，杜绝静默少计）', () => {
        expect(countLines('export type A = string')).toBe(1)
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
        expect(result.violations.join('\n')).toContain('kernel 外部依赖')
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