/// <reference types="node" />
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import {
    collectModuleUsages,
    readBaseBaseline,
    runLayerBoundaries
} from '../../../scripts/guard-layer-boundaries.mjs'

/**
 * 层边界守卫的**夹具自测**（T822 / T825 · Issue #421 · PRD AC1 / AC2 / AC5 / AC9）
 *
 * 落点说明：`vp test` 的 include 只覆盖 `packages/**` 与 `apps/**`（`scripts/**` 不会被跑到），
 * 故与 `release-versions` 同住 `packages/shared/__tests__/`。
 *
 * 分工：`scripts/guard-layer-boundaries.mjs` 是唯一事实来源；本文件只造 fixture 调它，⛔ 不复制判断逻辑。
 * 「改错必红」由**真实变异演练**证明（临时改脚本 ⇒ 本文件红 ⇒ 还原），⛔ 不在用例里自造假实现自证。
 *
 * ⛔ 不放 `apps/web`：该 program 出现 `node:*` 会把 `@types/node` 全局漏进去（PR #365 教训）。
 */

const tempDirs: string[] = []
afterEach(() => {
    while (tempDirs.length > 0) rmSync(String(tempDirs.pop()), { recursive: true, force: true })
})

interface Fixture {
    files?: Record<string, string>
    config?: unknown
}

/** 造一个临时 fixture 仓库根 */
const makeRoot = (fixture: Fixture) => {
    const root = mkdtempSync(join(tmpdir(), 'lb-guard-'))
    tempDirs.push(root)
    mkdirSync(join(root, 'packages'), { recursive: true })
    // 两个扫描根必须存在（缺失 = 口径漂移，守卫按「根不存在」判红）
    mkdirSync(join(root, 'apps/web/src'), { recursive: true })
    mkdirSync(join(root, 'apps/desktop/src/renderer/src'), { recursive: true })
    for (const [rel, content] of Object.entries(fixture.files ?? {})) {
        const abs = join(root, rel)
        mkdirSync(dirname(abs), { recursive: true })
        writeFileSync(abs, content)
    }
    if (fixture.config) {
        mkdirSync(join(root, 'scripts'), { recursive: true })
        writeFileSync(join(root, 'scripts/layer-boundaries.json'), JSON.stringify(fixture.config))
    }
    return root
}

const INFRA_SYNC =
    "import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'\n"
const INFRA_DB =
    "import { localDatabase } from '@nao-todo/infrastructure/src/persistence-local/db/local-database'\n"

const ENTRY_FEATURE = {
    file: 'apps/web/src/feature.ts',
    specifier: '@nao-todo/infrastructure',
    kind: 'runtime',
    modules: ['@nao-todo/infrastructure/src/persistence-sync/sync-service']
}

/** base = ok 的基线（与 BASE_CONFIG 同形、条目更少，用于 M2/M3 集合比对） */
const BASE_OK = {
    status: 'ok' as const,
    config: {
        assembly: { patterns: [{ file: 'apps/web/src/data-plane.ts' }] },
        legacy: { baseline: { runtime: 1, type: 0 }, entries: [ENTRY_FEATURE] }
    }
}

const BASE_CONFIG = {
    assembly: {
        patterns: [{ file: 'apps/web/src/data-plane.ts', role: 'composition-root' }]
    },
    legacy: {
        baseline: { runtime: 1, type: 0 },
        entries: [ENTRY_FEATURE]
    }
}

const BASE_FILES = {
    'apps/web/src/data-plane.ts': INFRA_SYNC,
    'apps/web/src/feature.ts': INFRA_SYNC
}

const run = (root: string, base: unknown = BASE_OK) =>
    runLayerBoundaries({ root, base: base as never })

describe('分类器（5 类 + 反例）', () => {
    it('多行 `import type { … }` ⇒ type（实现坑：不能按 `} from` 行回退）', () => {
        const source = [
            'import type {',
            '    ConflictListItem,',
            '    ConflictField',
            "} from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'",
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.kind)).toEqual(['type'])
    })

    it('行内 `import { type A, type B }` ⇒ type', () => {
        const source =
            "import { type ConflictListItem, type ConflictField } from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'\n"
        expect(collectModuleUsages(source)[0]?.kind).toBe('type')
    })

    it('混合 `import { f, type A }` ⇒ runtime（fail-closed）', () => {
        const source =
            "import { canRetryLocalConflict, type ConflictListItem } from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'\n"
        expect(collectModuleUsages(source)[0]?.kind).toBe('runtime')
    })

    it('`export type { A } from` ⇒ type；`export { A } from` ⇒ runtime', () => {
        expect(
            collectModuleUsages(
                "export type { ConflictListItem } from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'\n"
            )[0]?.kind
        ).toBe('type')
        expect(
            collectModuleUsages(
                "export { conflictObjectCount } from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'\n"
            )[0]?.kind
        ).toBe('runtime')
    })

    it('副作用 / 动态 / require ⇒ runtime', () => {
        const source = [
            "import '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'",
            "const a = await import('@nao-todo/infrastructure/src/persistence-local/crypto/epoch')",
            "const b = require('@nao-todo/infrastructure/src/persistence-local/session/local-session')",
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.kind)).toEqual([
            'runtime',
            'runtime',
            'runtime'
        ])
    })

    it('先剥注释：注释里的同串路径不计', () => {
        const source = [
            '// 见 @nao-todo/infrastructure/src/persistence-local/session/local-session 的说明',
            "/* import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session' */",
            "import { loadAudit } from '@nao-todo/infrastructure/src/persistence-sync/audit-log'",
            ''
        ].join('\n')
        const usages = collectModuleUsages(source)
        expect(usages).toHaveLength(1)
        expect(usages[0]?.specifier).toBe('@nao-todo/infrastructure/src/persistence-sync/audit-log')
    })
})

describe('M4：行号不因剥注释偏移（块注释按换行数补位）', () => {
    it('多行块注释之后的 import ⇒ 行号 = 说明符实际行（4）', () => {
        const source = [
            '/*',
            ' * 注释里的 @nao-todo/infrastructure 不算命中',
            ' */',
            "import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'",
            ''
        ].join('\n')
        const usages = collectModuleUsages(source)
        expect(usages).toHaveLength(1)
        expect(usages[0]?.line).toBe(4)
    })

    it('多行 import 语句 ⇒ 行号 = `from` 那行（不是语句头的第 1 行）', () => {
        const source = [
            'import {',
            '    createAutoRefreshController,',
            '    type AutoRefreshController',
            "} from '@nao-todo/infrastructure/src/persistence-sync/auto-refresh'",
            ''
        ].join('\n')
        expect(collectModuleUsages(source)[0]?.line).toBe(4)
    })
})

describe('F2：注释剥离不得被正则/字符串骗过（掩码 + 未闭合不当注释）', () => {
    const INFRA =
        "import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'"

    it('① 正则字面量 `const p = /[/*]/` + 后置真实越界 import ⇒ 仍被抓到（红）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                ...BASE_FILES,
                'apps/web/src/regex-trap.ts': `const pattern = /[/*]/\n${INFRA}\nexport const hit = pattern\n`
            }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/regex-trap.ts')

        const source = `const pattern = /[/*]/\n${INFRA}\n`
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )
    })

    it('② 真注释里写 @nao-todo/infrastructure（复刻 use-task-history.ts）⇒ 不计命中（绿）', () => {
        const source = [
            '// 见 @nao-todo/infrastructure/src/persistence-local/session/local-session 的说明',
            "/* import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session' */",
            'export const ok = 1',
            ''
        ].join('\n')
        expect(
            collectModuleUsages(source).filter((usage) =>
                usage.specifier.startsWith('@nao-todo/infrastructure')
            )
        ).toEqual([])
    })

    it('③ 字符串 / 模板字面量里含 `/*` ⇒ 不吞后续 import（绿）', () => {
        const source = ["const a = '/* 不是注释'", 'const b = `/* 也不是 ${a}`', INFRA, ''].join(
            '\n'
        )
        const specifiers = collectModuleUsages(source).map((usage) => usage.specifier)
        expect(specifiers).toContain('@nao-todo/infrastructure/src/persistence-sync/sync-service')
    })

    it('④ 正常块注释 + 多行 import ⇒ 行号 = 说明符实际行（M4 不回退）', () => {
        const source = [
            '/*',
            ' * 块注释（内部不含 import）',
            ' */',
            'import {',
            '    syncStatus,',
            "} from '@nao-todo/infrastructure/src/persistence-sync/sync-status'",
            ''
        ].join('\n')
        const usages = collectModuleUsages(source)
        expect(usages).toHaveLength(1)
        expect(usages[0]?.line).toBe(6)
    })
})

describe('F2 同族（T833）：正则字面量识别（三段式构造 / 除法 / 含 */ 的正则）', () => {
    const INFRA =
        "import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'"

    it('① 三段式：正则含 `/*` + 中间真实越界 + 后面真注释提供 `*/` ⇒ 必红', () => {
        const source = [
            'const cutPattern = /[/*]/',
            INFRA,
            '/* 末尾说明注释（提供配对的 */',
            'export const hit = cutPattern',
            ''
        ].join('\n')
        // 剥注释后越界仍在（正则内的 `/*` 不再开启注释态）
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/three-part.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/three-part.ts')
    })

    it('①b 箭头函数返回正则（`=> /[/*]/`）+ 中间越界 + 尾部注释 ⇒ 必红（arch 实测形态）', () => {
        const source = [
            'const ok = (s: string) => /[/*]/.test(s)',
            "import('@nao-todo/infrastructure/src/persistence-sync/sync-service')",
            '/* 尾部注释提供闭合 */',
            'export const hit = ok',
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/arrow-regex.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/arrow-regex.ts')
    })

    it('①c `=> /\\/*/`（无字符类，单靠 `>` 前导）⇒ 越界仍被抓（钉死 `>` 白名单）', () => {
        const source = [
            'const ok = (s: string) => /\\/*/.test(s)',
            "import('@nao-todo/infrastructure/src/persistence-sync/sync-service')",
            '/* 尾部注释提供闭合 */',
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )
    })

    it('② 除法 `a / b` 不得误进正则态 ⇒ 正常判定（该红照红）', () => {
        const source = ['const x = a / b', INFRA, 'export const y = x', ''].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/division.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/division.ts')
    })

    it('②b 除法后的块注释仍被掩码（不把注释内容当代码）', () => {
        const source = [
            'const x = a / b',
            '/* 注释里的 @nao-todo/infrastructure/x 不算 */',
            'export const y = x',
            ''
        ].join('\n')
        expect(
            collectModuleUsages(source).filter((usage) =>
                usage.specifier.startsWith('@nao-todo/infrastructure')
            )
        ).toEqual([])
    })

    it('③ 正则自身含 `*/`（`/[/*][*/]/`）⇒ 越界照红', () => {
        const source = ['const re = /[/*][*/]/', INFRA, ''].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(
            '@nao-todo/infrastructure/src/persistence-sync/sync-service'
        )
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/regex-star.ts': source }
        })
        expect(run(root).ok).toBe(false)
    })

    it('④ 正则后接真块注释 + 中间无越界 ⇒ 绿（不误报）', () => {
        const source = [
            'const re = /[/*]/',
            '/* 说明注释 */',
            'export const ok = re.test("x")',
            ''
        ].join('\n')
        expect(
            collectModuleUsages(source).filter((usage) =>
                usage.specifier.startsWith('@nao-todo/infrastructure')
            )
        ).toEqual([])
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/regex-comment.ts': source }
        })
        expect(run(root).violations).toEqual([])
    })

    it('⑥ 合法注释引用（use-task-history 形态）仍绿', () => {
        const source = [
            '// 见 @nao-todo/infrastructure/src/persistence-local/session/local-session 说明',
            'export const ok = 1',
            ''
        ].join('\n')
        expect(
            collectModuleUsages(source).filter((usage) =>
                usage.specifier.startsWith('@nao-todo/infrastructure')
            )
        ).toEqual([])
    })
})

describe('#423 收敛解：`)` / `]` / 标识符后的 `/` 纳入正则候选', () => {
    const LOCAL_SPEC = '@nao-todo/infrastructure/src/persistence-local/session/local-session'
    const INFRA_LOCAL = `import { localSession } from '${LOCAL_SPEC}'`

    /** 断言「说明符仍可见」+「仓扫判红」（两路都要，防只测其中一层） */
    const assertDetected = (source: string, name: string) => {
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toContain(LOCAL_SPEC)
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, [`apps/web/src/${name}.ts`]: source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(`新增越界：apps/web/src/${name}.ts`)
    }

    it('① Issue 构造：`if (s) /[a/*]/` + 尾部块注释 + 中间越界 ⇒ 红（改前绿）', () => {
        assertDetected(
            [
                'export const t = (s: string) => {',
                '    if (s) /[a/*]/.test(s)',
                '    return s',
                '}',
                INFRA_LOCAL,
                '/* 尾部注释 */',
                ''
            ].join('\n'),
            'issue-paren'
        )
    })

    it('② 反向对照：去掉尾部块注释 ⇒ 仍红（不依赖尾部注释因子）', () => {
        assertDetected(['if (s) /[a/*]/.test(s)', INFRA_LOCAL, ''].join('\n'), 'issue-no-tail')
    })

    it('③ 反向对照：正则紧跟 `=` ⇒ 红（既有口径不回退）', () => {
        assertDetected(
            ['const pattern = /[a/*]/', INFRA_LOCAL, '/* 尾部注释 */', ''].join('\n'),
            'issue-eq'
        )
    })

    it('④ `/[/*]/`、`/[\\w/*]/`、`/[a-z/*]/` 紧跟 `if (s)` ⇒ 三形态均红', () => {
        const forms = ['/[/*]/', '/[\\w/*]/', '/[a-z/*]/']
        forms.forEach((form, index) => {
            assertDetected(
                [`if (s) ${form}.test(s)`, INFRA_LOCAL, '/* 尾部注释 */', ''].join('\n'),
                `issue-form-${index}`
            )
        })
    })

    it('⑤ 标识符前导 `throw /[a/*]/` ⇒ 红（表达式前导关键词入集合）', () => {
        assertDetected(
            ['throw /[a/*]/', INFRA_LOCAL, '/* 尾部注释 */', ''].join('\n'),
            'issue-throw'
        )
    })

    it('⑥ 除法不误进正则态：`if (ok) total / 2` + 注释 + 真实 import ⇒ 只计真实 import', () => {
        const source = [
            'if (ok) total / 2',
            '/* 注释里的 @nao-todo/infrastructure/x 不算 */',
            INFRA_LOCAL,
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toEqual([LOCAL_SPEC])
    })
})

describe('#426 G1 缺口：正则候选位置紧跟的注释必须被掩码', () => {
    const KERNEL_DEEP = '@nao-todo/kernel/src/golang'
    const KERNEL_COMMENT_IMPORT = `import x from '${KERNEL_DEEP}'`
    const INFRA_LOCAL_SPEC = '@nao-todo/infrastructure/src/persistence-local/session/local-session'
    const INFRA_LOCAL = `import { localSession } from '${INFRA_LOCAL_SPEC}'`

    it('① `if (s) // …` 行注释被掩码（注释里的 import 消失）', () => {
        const source = `if (s) // ${KERNEL_COMMENT_IMPORT}\nexport const ok = 1\n`
        expect(collectModuleUsages(source)).toEqual([])
    })

    it('② `throw // …` 行注释被掩码（同一正则候选前导）', () => {
        const source = `throw // ${KERNEL_COMMENT_IMPORT}\n`
        expect(collectModuleUsages(source)).toEqual([])
    })

    it('③ `if (s) /* … */` 块注释被掩码', () => {
        const source = `if (s) /* ${KERNEL_COMMENT_IMPORT} */\nexport const ok = 1\n`
        expect(collectModuleUsages(source)).toEqual([])
    })

    it('④ 正向保真：#423 原例仍按正则处理（不回退）', () => {
        for (const first of ['if (s) /[a/*]/.test(s)', 'throw /[a/*]/']) {
            const source = [first, INFRA_LOCAL, ''].join('\n')
            expect(collectModuleUsages(source).map((usage) => usage.specifier)).toEqual([
                INFRA_LOCAL_SPEC
            ])
        }
    })

    it('⑤ `if (s) // …` 之后的真实越界 import 仍红（未吞后续代码）', () => {
        const source = ['if (s) // 说明', INFRA_LOCAL, ''].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toEqual([
            INFRA_LOCAL_SPEC
        ])
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/after-line-comment.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            '新增越界：apps/web/src/after-line-comment.ts'
        )
    })
})

describe('readBaseBaseline 四态（F3 顺带：reader 自身必须有夹具）', () => {
    /** 造一个有 git 历史的临时仓 */
    const makeGitRoot = (files: Record<string, string>) => {
        const root = mkdtempSync(join(tmpdir(), 'lb-git-'))
        tempDirs.push(root)
        const git = (args: string[]) =>
            execFileSync('git', args, {
                cwd: root,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe']
            })
        git(['init', '-q'])
        git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'config', 'user.email', 't@t'])
        git(['config', 'user.name', 't'])
        for (const [rel, content] of Object.entries(files)) {
            const abs = join(root, rel)
            mkdirSync(dirname(abs), { recursive: true })
            writeFileSync(abs, content)
        }
        git(['add', '-A'])
        git(['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'fixture'])
        return root
    }

    it('ok：base 上能读到合法基线', () => {
        const root = makeGitRoot({ 'scripts/layer-boundaries.json': JSON.stringify(BASE_CONFIG) })
        const result = readBaseBaseline(root, 'scripts/layer-boundaries.json', 'HEAD')
        expect(result.status).toBe('ok')
        if (result.status !== 'ok') throw new Error('期望 ok')
        expect(result.config?.legacy?.entries).toHaveLength(1)
    })

    it('missing-file：base 有提交但无该路径', () => {
        const root = makeGitRoot({ 'README.md': '# fixture\n' })
        const result = readBaseBaseline(root, 'scripts/layer-boundaries.json', 'HEAD')
        expect(result.status).toBe('missing-file')
    })

    it('unresolved：ref 本身取不到（push 强推全 0 / 缺 fetch）', () => {
        const root = makeGitRoot({ 'README.md': '# fixture\n' })
        const zero = '0000000000000000000000000000000000000000'
        expect(readBaseBaseline(root, 'scripts/layer-boundaries.json', zero).status).toBe(
            'unresolved'
        )
        expect(readBaseBaseline(root, 'scripts/layer-boundaries.json', 'HEAD~9').status).toBe(
            'unresolved'
        )
    })

    it('invalid：base 有该文件但 JSON 损坏（不得降级为 missing-file）', () => {
        const root = makeGitRoot({ 'scripts/layer-boundaries.json': '{"legacy": {broken' })
        const result = readBaseBaseline(root, 'scripts/layer-boundaries.json', 'HEAD')
        expect(result.status).toBe('invalid')
    })
})

describe('六道校验（fixture 根注入）', () => {
    it('基线一致 ⇒ 绿（files = 有命中文件数；assembly / type / runtime 分项）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const result = run(root)
        expect(result.violations).toEqual([])
        expect(result.ok).toBe(true)
        expect(result.summary.files).toBe(2)
        expect(result.summary.assembly.total).toBe(1)
        expect(result.summary.runtime.total).toBe(1)
        expect(result.summary.type.total).toBe(0)
    })

    it('① 新增越界 ⇒ 红', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/extra.ts': INFRA_SYNC }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/extra.ts')
    })

    it('② 失效条目（命中已消失）⇒ 红', () => {
        const root = makeRoot({
            config: {
                ...BASE_CONFIG,
                legacy: {
                    baseline: { runtime: 2, type: 0 },
                    entries: [
                        ...BASE_CONFIG.legacy.entries,
                        {
                            file: 'apps/web/src/gone.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime',
                            modules: ['@nao-todo/infrastructure/src/persistence-sync/sync-service']
                        }
                    ]
                }
            },
            files: { ...BASE_FILES, 'apps/web/src/gone.ts': 'export const ok = 1\n' }
        })
        const result = run(root, {
            status: 'ok',
            config: {
                ...BASE_CONFIG,
                legacy: { baseline: { runtime: 1, type: 0 }, entries: [ENTRY_FEATURE] }
            }
        })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('失效条目：apps/web/src/gone.ts')
    })

    it('M1-a：同文件**换模块** ⇒ 红（modules 未登记 / 已失效）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { 'apps/web/src/data-plane.ts': INFRA_SYNC, 'apps/web/src/feature.ts': INFRA_DB }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        const text = result.violations.join('\n')
        expect(text).toContain('条目模块集合不符：apps/web/src/feature.ts')
        expect(text).toContain(
            '未登记 [@nao-todo/infrastructure/src/persistence-local/db/local-database]'
        )
    })

    it('M1-b：同文件**加模块** ⇒ 红（多出的模块未登记）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                'apps/web/src/data-plane.ts': INFRA_SYNC,
                'apps/web/src/feature.ts': INFRA_SYNC + INFRA_DB
            }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('条目模块集合不符：apps/web/src/feature.ts')
    })

    it('M2：**删旧增新**（条目数不变）⇒ 红（比集合而非数量）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/swapped.ts': INFRA_SYNC }
        })
        const result = run(root, {
            status: 'ok',
            config: {
                ...BASE_CONFIG,
                legacy: {
                    baseline: { runtime: 1, type: 0 },
                    entries: [
                        {
                            file: 'apps/web/src/other.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime',
                            modules: ['@nao-todo/infrastructure/src/persistence-sync/sync-service']
                        }
                    ]
                }
            }
        })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('条目集合增加（只许减）')
    })

    it('④ 同一 file 同时在 assembly 与 legacy ⇒ 红', () => {
        const root = makeRoot({
            config: {
                ...BASE_CONFIG,
                legacy: {
                    baseline: { runtime: 2, type: 0 },
                    entries: [
                        ...BASE_CONFIG.legacy.entries,
                        {
                            file: 'apps/web/src/data-plane.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime',
                            modules: ['@nao-todo/infrastructure/src/persistence-sync/sync-service']
                        }
                    ]
                }
            },
            files: BASE_FILES
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('重复登记')
    })

    it('⑤ `components/**` 引 assembly 清单文件 ⇒ 红', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                ...BASE_FILES,
                'apps/web/src/components/bad.vue':
                    '<script setup lang="ts">\nimport { boot } from \'@/data-plane\'\n</script>\n'
            }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('components 引用装配')
    })

    it('⑥ 扫描到 0 个源文件 ⇒ 红（防空转）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: {} })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('扫描到 0 个源文件')
    })

    it('额外面：presentation* 与 domain-* 零容忍（类型引用同样算 · AC5）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                ...BASE_FILES,
                'packages/presentation/src/bad.ts': INFRA_SYNC,
                'packages/domain-task/src/also-bad.ts':
                    "import type { Foo } from '@nao-todo/presentation'\n",
                'packages/domain-task/src/ok.ts': "import type { Task } from './task'\n"
            }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        const text = result.violations.join('\n')
        expect(text).toContain('packages/presentation 禁引')
        expect(text).toContain('领域层禁引：packages/domain-task/src/also-bad.ts')
        expect(text).not.toContain('packages/domain-task/src/ok.ts')
    })

    it('M3-① base 有该文件 + 当前多一条 ⇒ 红（集合比对真的在跑）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/extra.ts': INFRA_SYNC }
        })
        const result = run(root, {
            status: 'ok',
            config: {
                ...BASE_CONFIG,
                legacy: { baseline: { runtime: 0, type: 0 }, entries: [] }
            }
        })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('条目集合增加（只许减）')
    })

    it('M3-② base 无该文件（首建）⇒ 允许建立 + 打印 note；声明数不符 ⇒ 红', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const firstTime = run(root, { status: 'missing-file' })
        expect(firstTime.ok).toBe(true)
        expect(firstTime.notes.join('\n')).toContain('基线首建')

        const drift = makeRoot({
            config: {
                ...BASE_CONFIG,
                legacy: { baseline: { runtime: 9, type: 0 }, entries: [ENTRY_FEATURE] }
            },
            files: BASE_FILES
        })
        const driftResult = run(drift, { status: 'missing-file' })
        expect(driftResult.ok).toBe(false)
        expect(driftResult.violations.join('\n')).toContain('legacy.baseline 声明与实际不符')
    })

    it('M3-③ 取不到 base ref ⇒ fail-closed 红（不许退回跳过）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const result = run(root, { status: 'unresolved' })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('取不到基线 ref')
    })

    it('M1-c：登记 A+B、实际只用 A（**减模块**）⇒ 红（已失效）', () => {
        const root = makeRoot({
            config: {
                ...BASE_CONFIG,
                legacy: {
                    baseline: { runtime: 1, type: 0 },
                    entries: [
                        {
                            ...ENTRY_FEATURE,
                            modules: [
                                '@nao-todo/infrastructure/src/persistence-sync/sync-service',
                                '@nao-todo/infrastructure/src/persistence-local/db/local-database'
                            ]
                        }
                    ]
                }
            },
            files: BASE_FILES
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            '已失效 [@nao-todo/infrastructure/src/persistence-local/db/local-database]'
        )
    })

    it('base 侧 JSON 损坏（invalid）⇒ fail-closed 红（不得降级为「首建」）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const result = run(root, { status: 'invalid' })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('基线 JSON 解析失败（fail-closed）')
    })

    it('3b：assembly **新增 pattern** ⇒ 红（相对 base 只许减）', () => {
        const root = makeRoot({
            config: {
                ...BASE_CONFIG,
                assembly: {
                    patterns: [
                        { file: 'apps/web/src/data-plane.ts', role: 'composition-root' },
                        { file: 'apps/web/src/components/leak.ts', role: 'sneaky' }
                    ]
                }
            },
            files: BASE_FILES
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            'assembly 模式增加（只许减）：相对 origin/main 新增 [apps/web/src/components/leak.ts]'
        )
    })

    it('3b：assembly **删除 pattern** ⇒ 绿（允许，删除不是新增）', () => {
        // 只保留 legacy 命中；base 里那条被删的模式（`ports/gone.ts`）当前已无命中 ⇒ 删除合法
        const root = makeRoot({
            config: { assembly: { patterns: [] }, legacy: BASE_CONFIG.legacy },
            files: { 'apps/web/src/feature.ts': INFRA_SYNC }
        })
        const result = run(root, {
            status: 'ok',
            config: {
                assembly: { patterns: [{ file: 'apps/web/src/ports/gone.ts' }] },
                legacy: BASE_CONFIG.legacy
            }
        })
        expect(result.violations).toEqual([])
        expect(result.ok).toBe(true)
    })

    it('需改 3：push 场景 base = `event.before` 取不到（全 0 / 不存在）⇒ 红（fail-closed）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const result = run(root, { status: 'unresolved' })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('取不到基线 ref')
    })

    it('matched 不参与判定：命中数变化不产生违规（只 note）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: BASE_FILES })
        const result = run(root)
        expect(result.ok).toBe(true)
        expect(result.notes.join('\n')).toContain('matched 仅展示，不参与判定')
    })

    it('F3：稳态（base 存在）下 `legacy.baseline.runtime` 改错 ⇒ 红', () => {
        const root = makeRoot({
            config: {
                ...BASE_CONFIG,
                legacy: { baseline: { runtime: 99, type: 0 }, entries: [ENTRY_FEATURE] }
            },
            files: BASE_FILES
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain(
            'legacy.baseline 声明与实际不符：runtime 声明 99 实际 1'
        )
    })

    it('F4：自身 config 损坏 ⇒ 干净 FAIL 块（不抛未捕获异常）', () => {
        const root = makeRoot({ files: BASE_FILES })
        mkdirSync(join(root, 'scripts'), { recursive: true })
        writeFileSync(join(root, 'scripts/layer-boundaries.json'), '{"legacy": {broken')
        expect(() => run(root)).not.toThrow()
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('自身基线 JSON 解析失败')
        expect(result.summary.files).toBe(0)
    })
})
describe('#432 AST 解析（新增覆盖 / fail-closed / .vue）', () => {
    const INFRA_SPEC = '@nao-todo/infrastructure/src/persistence-sync/sync-service'
    const INFRA = `import { syncService } from '${INFRA_SPEC}'`

    it('① #432 构造：`await /[a/*]/` + 尾部块注释 + 中间越界 ⇒ 命中（旧实现 []）', () => {
        const source = [
            'const f = async (s: string) => {',
            '    await /[a/*]/.test(s)',
            '}',
            INFRA,
            '/* 尾部注释 */',
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => usage.specifier)).toEqual([INFRA_SPEC])

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/await-regex.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/await-regex.ts')
    })

    it('② 除法反例：`a / b`、`await x / 2`、`total / 2` 不产生伪命中（越界照红）', () => {
        const source = [
            'const a = b / c',
            'const f = async () => {',
            '    const y = await x / 2',
            '}',
            'if (ok) total / 2',
            INFRA,
            ''
        ].join('\n')
        const usages = collectModuleUsages(source)
        expect(usages.map((usage) => usage.specifier)).toEqual([INFRA_SPEC])

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/division-ast.ts': source }
        })
        expect(run(root).ok).toBe(false)
    })

    it('③ #423 三例原文入参：`if (s)` / `throw` / `= /…/` 均仍命中', () => {
        for (const [first, name] of [
            ['if (s) /[a/*]/.test(s)', 'raw-if'],
            ['throw /[a/*]/', 'raw-throw'],
            ['const r = /[a/*]/', 'raw-eq']
        ] as const) {
            const source = [first, INFRA, '/* 尾部注释 */', ''].join('\n')
            expect(
                collectModuleUsages(source).map((usage) => usage.specifier),
                name
            ).toEqual([INFRA_SPEC])
            const root = makeRoot({
                config: BASE_CONFIG,
                files: { ...BASE_FILES, [`apps/web/src/${name}.ts`]: source }
            })
            const result = run(root)
            expect(result.ok, name).toBe(false)
            expect(result.violations.join('\n'), name).toContain(
                `新增越界：apps/web/src/${name}.ts`
            )
        }
    })

    it('④ `.vue`：`<script setup>` 内越界 ⇒ 红且行号为文件真实行', () => {
        const source = [
            '<template><div /></template>',
            '<script setup lang="ts">',
            INFRA,
            '</script>',
            ''
        ].join('\n')
        expect(collectModuleUsages(source, { fileName: 'probe.vue' })).toEqual([
            { specifier: INFRA_SPEC, kind: 'runtime', line: 3, interpolated: false }
        ])

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/probe.vue': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/probe.vue:3')
    })

    it('⑤ `.vue`：双 script 块行号不串；未闭合 `<script>` ⇒ fail-closed 红', () => {
        const dual = [
            '<script lang="ts">',
            'const a = 1',
            '</script>',
            '<script setup lang="ts">',
            INFRA,
            '</script>',
            ''
        ].join('\n')
        expect(collectModuleUsages(dual, { fileName: 'dual.vue' })[0]?.line).toBe(5)

        const unclosed = ['<script lang="ts">', INFRA, ''].join('\n')
        expect(() => collectModuleUsages(unclosed, { fileName: 'bad.vue' })).toThrow(
            /未闭合的 <script>/
        )
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/bad.vue': unclosed }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('解析失败：apps/web/src/bad.vue')
    })

    it('⑥ `export type { … } from` ⇒ type；`export * from` ⇒ runtime（lexer 会丢 type）', () => {
        const source = [
            `export type { SyncService } from '${INFRA_SPEC}'`,
            `export * from '${INFRA_SPEC}'`,
            ''
        ].join('\n')
        expect(collectModuleUsages(source)).toEqual([
            { specifier: INFRA_SPEC, kind: 'type', line: 1, interpolated: false },
            { specifier: INFRA_SPEC, kind: 'runtime', line: 2, interpolated: false }
        ])
    })

    it('⑦ `import x = require(…)` 与 `require(…)` ⇒ runtime', () => {
        const source = [
            `import svc = require('${INFRA_SPEC}')`,
            `const db = require('@nao-todo/infrastructure/src/persistence-local/db/local-database')`,
            ''
        ].join('\n')
        expect(collectModuleUsages(source).map((usage) => [usage.specifier, usage.kind])).toEqual([
            [INFRA_SPEC, 'runtime'],
            ['@nao-todo/infrastructure/src/persistence-local/db/local-database', 'runtime']
        ])
    })

    it('⑧ 解析失败 ⇒ 红（文件:行 + 摘要），不静默空集；空扫描 0 文件仍红', () => {
        const broken = "import { a from '@nao-todo/infrastructure/x'\n"
        expect(() => collectModuleUsages(broken, { fileName: 'broken.ts' })).toThrow(
            /解析失败：broken\.ts:1/
        )
        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/broken.ts': broken }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('解析失败：apps/web/src/broken.ts')

        const empty = makeRoot({ config: BASE_CONFIG })
        const emptyResult = run(empty)
        expect(emptyResult.ok).toBe(false)
        expect(emptyResult.violations.join('\n')).toContain('扫描到 0 个源文件')
    })
})
describe('#432 D1：含插值的动态说明符 fail-closed', () => {
    const INFRA_SPEC = '@nao-todo/infrastructure/src/persistence-sync/sync-service'
    /** 反引号用 fromCharCode 拼：避免本文件源码出现「import( + 反引号」，被 kernel 守卫静态扫成真实动态说明符 */
    const TICK = String.fromCharCode(96)
    const dynamicImport = (specifierSource: string) => `import(${TICK}${specifierSource}${TICK})`

    it('① 含 `${}` 的越界动态 import ⇒ 红（文案含 fail-closed，不看前缀）', () => {
        const source = [
            'const load = async (base: string) => {',
            '    await ' + dynamicImport('${base}/' + INFRA_SPEC),
            '}',
            ''
        ].join('\n')
        expect(collectModuleUsages(source)[0]?.interpolated).toBe(true)

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/dyn-interp.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        const text = result.violations.join('\n')
        expect(text).toContain('动态说明符无法静态校验（fail-closed）')
        expect(text).toContain('apps/web/src/dyn-interp.ts:2')
    })

    it('② 无插值模板 ⇒ 仍按静态说明符判（越界红 / 普通相对路径绿）', () => {
        const forbidden = 'export const load = () => ' + dynamicImport(INFRA_SPEC) + '\n'
        expect(collectModuleUsages(forbidden)[0]).toMatchObject({
            specifier: INFRA_SPEC,
            kind: 'runtime',
            interpolated: false
        })
        const badRoot = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/dyn-static.ts': forbidden }
        })
        expect(run(badRoot).violations.join('\n')).toContain('新增越界：apps/web/src/dyn-static.ts')

        const benign = 'export const load = () => ' + dynamicImport('./local') + '\n'
        const okRoot = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/dyn-benign.ts': benign }
        })
        expect(run(okRoot).violations).toEqual([])
    })

    it('③ 含 `${}` 但目标是包根 ⇒ 也红（fail-closed 只看能否静态判定）', () => {
        const source = [
            'const load = async (name: string) => {',
            '    await ' + dynamicImport('@nao-todo/domain-task/${name}'),
            '}',
            ''
        ].join('\n')
        expect(collectModuleUsages(source)[0]?.interpolated).toBe(true)

        const root = makeRoot({
            config: BASE_CONFIG,
            files: { ...BASE_FILES, 'apps/web/src/dyn-root.ts': source }
        })
        const result = run(root)
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('apps/web/src/dyn-root.ts:2')
        expect(result.violations.join('\n')).toContain('fail-closed')
    })
})

describe('#426 条目6：domainSharedDeep 白名单（新增/失效/重复/base 只减不增）', () => {
    const DEEP_FILE = 'packages/domain-x/src/service.ts'
    const QUERY = '@nao-todo/shared/valueobjects/query-options'
    const UNWRAP = '@nao-todo/shared/utils/unwrap-go-error'
    const withDeep = (entries: { file: string; specifier: string }[]) => ({
        ...BASE_CONFIG,
        domainSharedDeep: { entries }
    })
    const entry = (specifier: string) => ({ file: DEEP_FILE, specifier })
    const deepSource = (specifiers: string[]) =>
        [
            ...specifiers.map((specifier) => `import { value } from '${specifier}'`),
            'export const ok = value',
            ''
        ].join('\n')
    const makeDeepRoot = (entries: { file: string; specifier: string }[], specifiers: string[]) =>
        makeRoot({
            config: withDeep(entries),
            files: {
                ...BASE_FILES,
                [DEEP_FILE]: deepSource(specifiers)
            }
        })

    it('命中与登记一致 ⇒ 绿；base 段缺失（首建）⇒ 仅 note', () => {
        const root = makeDeepRoot([entry(QUERY)], [QUERY])
        const result = run(root, { status: 'ok', config: BASE_CONFIG })
        expect(result.violations).toEqual([])
        expect(result.notes.join('\n')).toContain('domainSharedDeep')
    })

    it('新增一条未登记 ⇒ 红（新增即红）', () => {
        const root = makeDeepRoot([], [QUERY])
        const result = run(root, { status: 'ok', config: withDeep([]) })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('domain→shared 深路径未登记（新增即红）')
        expect(result.violations.join('\n')).toContain(DEEP_FILE)
    })

    it('登记项已无引用 ⇒ 红（失效即红）', () => {
        const root = makeDeepRoot([entry(QUERY)], [UNWRAP])
        const result = run(root, { status: 'ok', config: withDeep([entry(QUERY)]) })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('domainSharedDeep 条目失效')
    })

    it('同一 (file, specifier) 登记两次 ⇒ 红（增条即红）', () => {
        const root = makeDeepRoot([entry(QUERY), entry(QUERY)], [QUERY])
        const result = run(root, { status: 'ok', config: withDeep([entry(QUERY)]) })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('domainSharedDeep 重复登记')
    })

    it('相对 base 增加条目 ⇒ 红（只减不增）', () => {
        const root = makeDeepRoot([entry(QUERY), entry(UNWRAP)], [QUERY, UNWRAP])
        const result = run(root, {
            status: 'ok',
            config: withDeep([entry(QUERY)])
        })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('domainSharedDeep 条目增加（只许减）')
    })
})