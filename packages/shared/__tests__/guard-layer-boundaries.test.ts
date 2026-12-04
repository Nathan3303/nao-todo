/// <reference types="node" />
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import {
    collectModuleUsages,
    runLayerBoundaries,
    stripComments
} from '../../../scripts/guard-layer-boundaries.mjs'

/**
 * 层边界守卫的**夹具自测**（T822 / Issue #421 · PRD AC1 / AC2 / AC5 / AC9）
 *
 * 落点说明：`vp test` 的 include 只覆盖 `packages/**` 与 `apps/**`，故脚本的用例与
 * `release-versions` 同住 `packages/shared/__tests__/`（PM 原话「脚本同目录或 scripts/__tests__」在
 * 本仓不可运行 —— 已在回执报备）。
 *
 * 分工：`scripts/guard-layer-boundaries.mjs` 是唯一事实来源（分类器 / 六道校验 / 输出都由它给）；
 * 本文件只造 fixture 调它，⛔ 不复制判断逻辑（唯一例外是「反向自证」里的退化实现，用来证明夹具**可杀**）。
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

const BASE_CONFIG = {
    assembly: { patterns: [{ file: 'apps/web/src/data-plane.ts', role: 'composition-root' }] },
    legacy: {
        entries: [
            {
                file: 'apps/web/src/feature.ts',
                specifier: '@nao-todo/infrastructure',
                kind: 'runtime'
            }
        ]
    }
}

const INFRA_IMPORT =
    "import { syncService } from '@nao-todo/infrastructure/src/persistence-sync/sync-service'\n"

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

    it('先剥注释：注释里的同串路径不计（`use-task-history.ts:4` 实况）', () => {
        const source = [
            '// 见 @nao-todo/infrastructure/src/persistence-local/session/local-session 的说明',
            "/* import { localSession } from '@nao-todo/infrastructure/src/persistence-local/session/local-session' */",
            "import { loadAudit } from '@nao-todo/infrastructure/src/persistence-sync/audit-log'",
            ''
        ].join('\n')
        const stripped = stripComments(source)
        expect(stripped).not.toContain('注释里的同串路径'.repeat(0) + 'local-session 的说明')
        const usages = collectModuleUsages(stripped)
        expect(usages).toHaveLength(1)
        expect(usages[0]?.specifier).toBe('@nao-todo/infrastructure/src/persistence-sync/audit-log')
    })
})

describe('反向自证：夹具必须能杀「按 from 行回退」的退化实现', () => {
    /**
     * 退化实现（arch 第一版踩的坑）：只用 `from '…'` 那一行前 40 字符判类型 ⇒
     * 多行 `import type { … } from` 会丢 `type` 关键字。
     */
    const naiveKindOf = (source: string): 'type' | 'runtime' => {
        const line = source.split('\n').find((text) => text.includes('from ')) ?? ''
        return /import\s+type\b/.test(line) ? 'type' : 'runtime'
    }

    it('多行 import type：真实现 = type，退化实现 = runtime（⇒ 夹具可杀，不是自证）', () => {
        const source = [
            'import type {',
            '    ConflictListItem,',
            "} from '@nao-todo/infrastructure/src/persistence-sync/conflict-journal'",
            ''
        ].join('\n')
        expect(collectModuleUsages(source)[0]?.kind).toBe('type')
        expect(naiveKindOf(source)).toBe('runtime')
        expect(naiveKindOf(source)).not.toBe(collectModuleUsages(source)[0]?.kind)
    })
})

describe('六道校验（fixture 根注入）', () => {
    it('基线一致 ⇒ 绿（files = 有命中文件数；assembly / type / runtime 分项）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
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
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT,
                'apps/web/src/extra.ts': INFRA_IMPORT
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('新增越界：apps/web/src/extra.ts')
    })

    it('② 删掉一条仍有效的 legacy 条目（= 条目失效未删）⇒ 红', () => {
        const root = makeRoot({
            config: {
                assembly: BASE_CONFIG.assembly,
                legacy: {
                    entries: [
                        ...BASE_CONFIG.legacy.entries,
                        {
                            file: 'apps/web/src/gone.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime'
                        }
                    ]
                }
            },
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT,
                'apps/web/src/gone.ts': 'export const ok = 1\n'
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('失效条目：apps/web/src/gone.ts')
    })

    it('③ 条目数比 HEAD 增加 ⇒ 红（只许减）', () => {
        const root = makeRoot({
            config: {
                assembly: BASE_CONFIG.assembly,
                legacy: {
                    entries: [
                        ...BASE_CONFIG.legacy.entries,
                        {
                            file: 'apps/web/src/another.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime'
                        }
                    ]
                }
            },
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT,
                'apps/web/src/another.ts': INFRA_IMPORT
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('条目数增加（runtime）')
    })

    it('④ 同一 file 同时在 assembly 与 legacy ⇒ 红', () => {
        const root = makeRoot({
            config: {
                assembly: BASE_CONFIG.assembly,
                legacy: {
                    entries: [
                        ...BASE_CONFIG.legacy.entries,
                        {
                            file: 'apps/web/src/data-plane.ts',
                            specifier: '@nao-todo/infrastructure',
                            kind: 'runtime'
                        }
                    ]
                }
            },
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('重复登记')
    })

    it('⑤ `components/**` 引 assembly 清单文件 ⇒ 红', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT,
                'apps/web/src/components/bad.vue':
                    '<script setup lang="ts">\nimport { boot } from \'@/data-plane\'\n</script>\n'
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('components 引用装配')
    })

    it('⑥ 扫描到 0 个源文件 ⇒ 红（防空转）', () => {
        const root = makeRoot({ config: BASE_CONFIG, files: {} })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        expect(result.violations.join('\n')).toContain('扫描到 0 个源文件')
    })

    it('额外面：presentation* 与 domain-* 零容忍（类型引用同样算 · AC5）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT,
                'packages/presentation/src/bad.ts': INFRA_IMPORT,
                'packages/domain-task/src/also-bad.ts':
                    "import type { Foo } from '@nao-todo/presentation'\n",
                'packages/domain-task/src/ok.ts': "import type { Task } from './task'\n"
            }
        })
        const result = runLayerBoundaries({ root, headConfig: BASE_CONFIG })
        expect(result.ok).toBe(false)
        const text = result.violations.join('\n')
        expect(text).toContain('packages/presentation 禁引')
        expect(text).toContain('领域层禁引：packages/domain-task/src/also-bad.ts')
        expect(text).not.toContain('packages/domain-task/src/ok.ts')
    })

    it('HEAD 无基线（首建）⇒ 跳过条目数比对并显式说明（不静默）', () => {
        const root = makeRoot({
            config: BASE_CONFIG,
            files: {
                'apps/web/src/data-plane.ts': INFRA_IMPORT,
                'apps/web/src/feature.ts': INFRA_IMPORT
            }
        })
        const result = runLayerBoundaries({ root, headConfig: null })
        expect(result.ok).toBe(true)
        expect(result.notes.join('\n')).toContain('基线首建')
    })
})