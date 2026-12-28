import { describe, expect, it } from 'vite-plus/test'
import { messages } from '@nao-todo/shared/locales/messages'

/**
 * T885-12/13 静态契约：AC11 设计一致性 + AC12 FEATURES / ADR / design PASS
 */

const rawModules = import.meta.glob(
    [
        '/FEATURES.md',
        '/.nao-fleet/tasks/T885-task-archive-entry/design.md',
        '/.nao-fleet/tasks/T885-task-archive-entry/adr-task-archive-semantics.md',
        '/packages/presentation/task/components/multi-select/task-multi-select-panel.vue',
        '/packages/presentation/task/components/multi-select/use-task-multi-select-panel.ts',
        '/packages/presentation/task/components/task-details/details.vue',
        '/apps/web/src/views/index/search/entry.vue',
        '/packages/shared/components/task-archived-badge/task-archived-badge.vue',
        '/apps/web/src/components/sync/sync-status-bar.vue'
    ],
    { query: '?raw', import: 'default', eager: true }
) as Record<string, string>

const rawOf = (path: string): string => rawModules[path] ?? ''

describe('T885-12 AC11 设计一致性静态契约', () => {
    it('新增批量归档文案中英齐备且说人话', () => {
        const zh = messages['zh-CN'] as unknown as Record<string, string>
        const en = messages['en-US'] as unknown as Record<string, string>
        const keys = [
            'task.multiSelect.archive',
            'task.multiSelect.archiveConfirmTitle',
            'task.multiSelect.archiveConfirmContent',
            'task.multiSelect.archiveSuccess',
            'task.multiSelect.archivePartialSummary',
            'task.multiSelect.retryFailed',
            'task.multiSelect.retrying',
            'task.multiSelect.retryFailedAria'
        ]
        for (const key of keys) {
            expect(zh[key]?.trim(), `zh ${key}`).toBeTruthy()
            expect(en[key]?.trim(), `en ${key}`).toBeTruthy()
        }
        expect(zh['task.multiSelect.archivePartialSummary']).toBe(
            '已归档 {succeeded} 项，{failed} 项失败'
        )
        expect(zh['task.multiSelect.retryFailed']).toBe('重试失败项')
        expect(zh['task.multiSelect.retrying']).toBe('重试中…')
    })

    it('批量面板：归档按钮 + 失败区（role=alert/aria-live/原因滚动/重试）+ 令牌与断点 + 40px 命中盒', () => {
        const panel = rawOf(
            '/packages/presentation/task/components/multi-select/task-multi-select-panel.vue'
        )
        expect(panel).not.toBe('')
        expect(panel).toContain('data-role="batch-archive"')
        expect(panel).toContain('data-archive-failure')
        expect(panel).toContain('role="alert"')
        expect(panel).toContain('aria-live="polite"')
        expect(panel).toContain('ms-archive-failure__retry')
        expect(panel).toContain('task.multiSelect.archivePartialSummary')
        expect(panel).toContain('task.multiSelect.retryFailedAria')
        expect(panel).toContain('max-height: 120px')
        expect(panel).toContain('overflow-y: auto')
        // 新失败区只用既有 nue-* token（无硬编码色值）
        expect(panel).toContain('var(--nue-error-color-10)')
        expect(panel).toContain('var(--nue-error-color-70)')
        expect(panel).toContain('var(--nue-primary-text-color)')
        expect(panel).toContain('var(--nue-padding-xs)')
        expect(panel).toContain('var(--nue-gap-xs)')
        // 命中区 40×40 + 三档断点
        expect(panel).toContain('max(100%, 40px)')
        expect(panel).toContain('@media (max-width: 445px)')
        expect(panel).toContain('@media (min-width: 1200px)')
        // 复用既有加载态与禁用门控
        expect(panel).toContain('actionsDisabled')
        expect(panel).toContain('retryingArchive')
    })

    it('批量归档组合式：轻确认 + 失败集 + 仅重试失败项', () => {
        const source = rawOf(
            '/packages/presentation/task/components/multi-select/use-task-multi-select-panel.ts'
        )
        expect(source).toContain('NueConfirm')
        expect(source).toContain("kind: 'archive'")
        expect(source).toContain('retryArchiveFailed')
        expect(source).toContain('failedIds')
        expect(source).toContain('task.multiSelect.archiveConfirmTitle')
    })

    it('归档徽标：图标 + 文案 + 中性弱化色；搜索行与详情共用（含 data-archived 灰阶）', () => {
        const badge = rawOf(
            '/packages/shared/components/task-archived-badge/task-archived-badge.vue'
        )
        expect(badge).toContain('name="archive"')
        expect(badge).toContain('aria-hidden="true"')
        expect(badge).toContain('data-archived-badge')
        expect(badge).toContain('var(--nue-primary-color-700)')
        expect(badge).toContain('var(--nue-primary-color-200)')
        expect(badge).toContain('var(--nue-primary-color-600)')
        expect(badge).toContain('var(--nue-text-2xs)')

        const entry = rawOf('/apps/web/src/views/index/search/entry.vue')
        expect(entry).toContain('TaskArchivedBadge')
        expect(entry).toContain(":data-archived=\"row.task.isArchived ? 'true' : 'false'\"")
        expect(entry).toContain('filter: grayscale(1)')

        const details = rawOf('/packages/presentation/task/components/task-details/details.vue')
        expect(details).toContain('TaskArchivedBadge')
        expect(details).toContain('task.details.archivedBadge')
        expect(details).toContain('data-archived-hint')
        expect(details).toContain('filter: grayscale(1)')
    })

    it('AC4 同步失败沿用既有可见反馈（失败计数文案不静默）', () => {
        const statusBar = rawOf('/apps/web/src/components/sync/sync-status-bar.vue')
        expect(statusBar).toContain("t('sync.failed'")
        const zh = messages['zh-CN'] as unknown as Record<string, string>
        expect(zh['sync.failed']).toContain('失败')
    })

    it('design.md 存在且 AC1–AC12 逐条给出 PASS/不在设计面结论', () => {
        const design = rawOf('/.nao-fleet/tasks/T885-task-archive-entry/design.md')
        expect(design).not.toBe('')
        for (const ac of [1, 2, 3, 4, 5, 6, 7, 9, 10, 11]) {
            expect(design, `AC${ac}`).toContain(`AC${ac} PASS`)
        }
        expect(design).toContain('AC8 不在设计面')
        expect(design).toContain('AC12 不在设计面')
    })
})

describe('T885-13 AC12 FEATURES.md §2/§4/§18 与 ADR 落盘', () => {
    it('FEATURES.md 无旧表述残留，§2/§4/§18 与实现一致', () => {
        const features = rawOf('/FEATURES.md')
        expect(features).not.toBe('')
        for (const stale of [
            '任务**无独立归档入口**',
            '只能随清单归档',
            '任务级独立归档入口**：只能随清单归档',
            '无批量归档'
        ]) {
            expect(features, stale).not.toContain(stale)
        }
        const section2 = features.slice(
            features.indexOf('## 2. 任务管理'),
            features.indexOf('## 3. 提醒')
        )
        expect(section2).toContain('单独归档')
        expect(section2).toContain('批量归档')
        expect(section2).toContain('重试失败项')
        expect(section2).toContain('包含已归档')

        const section4 = features.slice(
            features.indexOf('## 4. 清单'),
            features.indexOf('## 5. 标签')
        )
        expect(section4).toContain('恢复清单内**全部任务**（含单独归档者）')

        const section18 = features.slice(
            features.indexOf('## 18. 已知限制'),
            features.indexOf('## 19.')
        )
        expect(section18).toContain('包含已归档')
        expect(section18).not.toContain('只能随清单归档')
        expect(section18).not.toContain('无批量归档')
    })

    it('adr-task-archive-semantics.md 落盘（≤60 行）且含必需节与三条决议', () => {
        const adr = rawOf('/.nao-fleet/tasks/T885-task-archive-entry/adr-task-archive-semantics.md')
        expect(adr).not.toBe('')
        expect(adr.split(/\r?\n/).filter((line) => line.trim() !== '').length).toBeLessThanOrEqual(
            60
        )
        for (const section of [
            '## 背景',
            '## 决策',
            '## 理由',
            '## 对照过的备选模式',
            '## 参考来源'
        ]) {
            expect(adr, section).toContain(section)
        }
        expect(adr).toContain('复用既有 `archivedAt` 零契约')
        expect(adr).toContain('不做父→子数据级联')
        expect(adr).toContain('取消清单归档恢复全部任务')
    })
})