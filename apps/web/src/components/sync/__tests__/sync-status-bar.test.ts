// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, type Ref } from 'vue'
import { NueButton, NueDialog, NueDiv, NueDropdown, NueText } from 'nue-ui'
import SyncStatusBar from '../sync-status-bar.vue'
import { bindRailBottomHost, unbindRailBottomHost } from '@/components/app/aside-v2/rail-host'
import { setLocale } from '@nao-todo/shared/locales'
import {
    resetReadOnlyForTest,
    setOffline,
    setOfflineEntryActive
} from '@nao-todo/presentation/offline'

/**
 * 同步状态（轨道底部）组件断言
 * @description SHELL-02 4 例保持（宿主注入 / 宿主缺失负向 / click+Esc+焦点归还 / 三态文案）；
 *              T115b/r7 补：`syncTimeSource` / 角标取值 / aria-label 异常态 / live region 新档；
 *              以及由 `offline-status.vue`（已删除）迁入面板的 ②③④⑤ 文案用例
 *              （AC8 / AC9 / AC13b，含负向「不得出现 null/Invalid Date/1970」与「两条独立不合并」）。
 * @see docs/adr/2026-09-10-shell-02-sync-status-rail-teleport.md
 * @see docs/adr/2026-09-23-two-end-sync-status-unification.md（D-3 顶部零挂载 / D-4 指示通道）
 */

type MockSyncStatus = {
    syncing: boolean
    lastSyncAt: string | null
    mirrorPulledAt: string | null
    mirrorTruncated: boolean
    pendingCount: number
    failedCount: number
    preferenceFailedCount: number
    conflictCount: number
    droppedFieldCount: number
    paused: boolean
    lastError: string | null
}

const defaultStatus = (): MockSyncStatus => ({
    syncing: false,
    lastSyncAt: null,
    mirrorPulledAt: null,
    mirrorTruncated: false,
    pendingCount: 0,
    failedCount: 0,
    preferenceFailedCount: 0,
    conflictCount: 0,
    droppedFieldCount: 0,
    paused: false,
    lastError: null
})

// 组件已 colocate 于 webapp，其 `@/hooks` 与 root vitest 别名（apps/web/src）天然一致（SHELL-02 R9 陷阱退役）；
// 此处 mock 仅为隔离 `@nao-todo/infrastructure` 单例（jsdom 下无真实同步/IndexedDB）。
const hooksMock = vi.hoisted(() => ({
    status: undefined as unknown,
    manualSyncing: undefined as unknown,
    run: undefined as unknown,
    loadedCount: undefined as unknown
}))

vi.mock('@/hooks', async () => {
    const { computed, ref } = await import('vue')
    // 421 P1：`limit` / `canRetry` / `objectCount` 由 `useConflictUx` 提供 ⇒ 夹具用**真实**判据
    const { CONFLICT_JOURNAL_LIMIT, canRetryLocalConflict, conflictObjectCount } =
        await import('@nao-todo/infrastructure/src/persistence-sync/conflict-journal')
    const status = ref<MockSyncStatus>({
        syncing: false,
        lastSyncAt: null,
        mirrorPulledAt: null,
        mirrorTruncated: false,
        pendingCount: 0,
        failedCount: 0,
        preferenceFailedCount: 0,
        conflictCount: 0,
        droppedFieldCount: 0,
        paused: false,
        lastError: null
    })
    const manualSyncing = ref(false)
    const run = vi.fn()
    const loadedCount = ref(0)
    // T338：SyncStatusBar 渲染 ConflictDialog ⇒ 需提供 useConflictUx（本文件不测冲突，给空态）
    const conflictItems = ref([])
    const conflict = {
        items: conflictItems,
        folded: ref(false),
        foldedReason: ref(null),
        loading: ref(false),
        error: ref(null),
        comparison: ref(null),
        titles: ref({}),
        retryFailed: ref(false),
        refresh: vi.fn(async () => {}),
        compare: vi.fn(async () => {}),
        keepServer: vi.fn(async () => {}),
        retryLocal: vi.fn(async () => {}),
        limit: CONFLICT_JOURNAL_LIMIT,
        canRetry: canRetryLocalConflict,
        objectCount: computed(() => conflictObjectCount(conflictItems.value))
    }
    hooksMock.status = status
    hooksMock.manualSyncing = manualSyncing
    hooksMock.run = run
    hooksMock.loadedCount = loadedCount
    return {
        useSyncStatus: () => ({ status }),
        useManualSync: () => ({ syncing: manualSyncing, run }),
        useMirrorLoadedCount: () => loadedCount,
        useConflictUx: () => conflict
    }
})

/**
 * 组件源码（`?raw`）：DESIGN §5.4 的**样式契约**断言用 —— jsdom 不应用 SFC `<style scoped>`，
 * 分隔线 / 限高内滚 / 点击区高度等只能按源文本核（同 `safe-area.test.ts` 手法）。
 */
const sourceModules = import.meta.glob<string>('../sync-status-bar.vue', {
    query: '?raw',
    import: 'default',
    eager: true
})

const componentSource = (): string => {
    const values = Object.values(sourceModules)
    expect(values.length).toBe(1)
    return values[0]!
}

const status = (): Ref<MockSyncStatus> => hooksMock.status as Ref<MockSyncStatus>
const loadedCount = (): Ref<number> => hooksMock.loadedCount as Ref<number>
const manualSyncing = (): Ref<boolean> => hooksMock.manualSyncing as Ref<boolean>

// jsdom 未实现 ResizeObserver；D5=B（`:transparent="true"`）下库在 mounted 内 new ResizeObserver
// （nue-ui 1.10.58 / 1.11.0 同构）→ 测试环境补最小桩（非透明模式不创建，产品代码不依赖）
vi.stubGlobal(
    'ResizeObserver',
    class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
    }
)

let wrapper: VueWrapper | null = null

/** 挂载组件（轨道按钮/面板经 Teleport 进入注入点，故断言一律查 document） */
const mountBar = (props: Record<string, unknown> = {}): VueWrapper => {
    wrapper = mount(SyncStatusBar, {
        props,
        attachTo: document.body,
        global: {
            components: {
                'nue-button': NueButton,
                'nue-dialog': NueDialog,
                'nue-div': NueDiv,
                'nue-dropdown': NueDropdown,
                'nue-text': NueText
            }
        }
    })
    return wrapper
}

/** 建注入点宿主并挂到文档（消费侧用元素目标 + v-if，不走字符串选择器） */
const createHost = (): HTMLElement => {
    const host = document.createElement('div')
    host.id = 'AppAsideRailBottomSlot'
    document.body.appendChild(host)
    bindRailBottomHost(host)
    return host
}

/** 等待库 open/@open 门控两级提交（库在 nextTick 内 emit('open')） */
const settle = async (): Promise<void> => {
    await nextTick()
    await nextTick()
}

const railButton = (): HTMLButtonElement | null =>
    document.querySelector<HTMLButtonElement>('.sync-rail-btn')

const openPanel = (): void => {
    railButton()?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

/** 建宿主 + 挂载 + 打开面板（面板内容断言前置） */
const openWithPanel = async (props: Record<string, unknown> = {}): Promise<void> => {
    createHost()
    mountBar(props)
    await settle()
    openPanel()
    await settle()
}

const panel = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('.nue-dropdown--sync-panel')

const panelText = (): string => panel()?.textContent ?? ''

/** 读屏活动区域文本（NFR：只播摘要，不播 lastError 全文） */
const liveSummary = (): string =>
    document.querySelector('.sync-live-region')?.textContent?.trim() ?? ''

const badge = (): string => railButton()?.className.match(/is-data-(alert|warn)/)?.[0] ?? ''

const ariaLabel = (): string | null => railButton()?.getAttribute('aria-label') ?? null

beforeEach(() => {
    status().value = defaultStatus()
    loadedCount().value = 0
    manualSyncing().value = false
    resetReadOnlyForTest()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    unbindRailBottomHost()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    resetReadOnlyForTest()
})

describe('SyncStatusBar - SHELL-02 轨道同步状态', () => {
    it('宿主存在：渲染进注入点，轨道按钮存在', async () => {
        mountBar()
        await settle()
        // 挂载时机未到（注册表尚未置位）：不渲染、无残留
        expect(document.querySelector('.sync-rail-btn')).toBeNull()

        const host = createHost()
        await settle()

        const button = host.querySelector<HTMLButtonElement>('.sync-rail-btn')
        expect(button).toBeTruthy()
        // 全文档唯一（未在组件原挂载处重复渲染）
        expect(document.querySelectorAll('.sync-rail-btn').length).toBe(1)
        // C13：aria-label 走 i18n、aria-expanded 走 trigger slot 的 visible（关闭态 false）
        expect(button?.getAttribute('aria-label')).toBe('同步')
        expect(button?.getAttribute('aria-expanded')).toBe('false')
        // C12：关闭态不得出现库内 <span>无选项</span> 回落（default slot 保留常驻结构 <li>）
        expect(document.querySelector('.nue-dropdown__empty-text')).toBeNull()
        // 常态无数据可信度角标（通道③）
        expect(badge()).toBe('')
    })

    it('T521 变体改绑：宿主切到抽屉工具区 ⇒ 按钮只在新宿主（无重复节点）', async () => {
        mountBar()
        const railHost = createHost()
        await settle()
        expect(railHost.querySelectorAll('.sync-rail-btn').length).toBe(1)

        // 变体切换：新宿主（抽屉工具区）绑定后，旧宿主离开文档
        const drawerHost = document.createElement('div')
        drawerHost.id = 'AppAsideDrawerBottomSlot'
        document.body.appendChild(drawerHost)
        bindRailBottomHost(drawerHost, 'drawer')
        railHost.remove()
        await settle()

        expect(railHost.querySelectorAll('.sync-rail-btn').length).toBe(0)
        expect(drawerHost.querySelectorAll('.sync-rail-btn').length).toBe(1)
        expect(document.querySelectorAll('.sync-rail-btn').length).toBe(1)

        // 迟到的旧宿主解绑不得抢走新宿主（切换瞬间不丢同步状态）
        unbindRailBottomHost(railHost)
        await settle()
        expect(drawerHost.querySelectorAll('.sync-rail-btn').length).toBe(1)
        expect(document.querySelectorAll('.sync-rail-btn').length).toBe(1)
    })

    it('宿主缺失：不渲染且无 warn/error（负向闭环，C3/C5）', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})

        unbindRailBottomHost()
        mountBar()
        await settle()

        expect(document.querySelector('.sync-rail-btn')).toBeNull()
        expect(document.querySelector('.nue-dropdown')).toBeNull()
        expect(warn).not.toHaveBeenCalled()
        expect(error).not.toHaveBeenCalled()
    })

    it('click 开面板 + Esc 关 + 焦点归还轨道按钮', async () => {
        createHost()
        mountBar()
        await settle()

        const button = railButton()
        expect(button).toBeTruthy()

        openPanel()
        await settle()

        // 打开态：面板生效（data-visible）且内容行/动作按钮结构在位（AC-03 Tab 目标）。
        expect(document.querySelector('.nue-dropdown')?.getAttribute('data-visible')).toBe('true')
        expect(panel()).toBeTruthy()
        expect(panelText()).toContain('从未同步')
        const actionButton = panel()?.querySelector<HTMLButtonElement>('button.nue-button')
        expect(actionButton).toBeTruthy()
        expect(actionButton?.textContent).toContain('立即同步')
        expect(button?.getAttribute('aria-expanded')).toBe('true')
        // 面板行一律 <li>（P8 / C12）
        expect(panel()?.querySelector('li')).toBeTruthy()

        // Esc 关闭（NueOverlay 承接 keydown → 库 emit('close')）
        const overlay = document.querySelector<HTMLElement>('.nue-dropdown-overlay')
        expect(overlay).toBeTruthy()
        overlay?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        await settle()

        // R5（去 tooltip 包裹后点击目标变化）：再开一次 ⇒ 点「外部」（overlay）仍能关闭
        openPanel()
        await settle()
        expect(document.querySelector('.nue-dropdown')?.getAttribute('data-visible')).toBe('true')
        document
            .querySelector<HTMLElement>('.nue-dropdown-overlay')
            ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await settle()
        expect(document.querySelector('.nue-dropdown')?.getAttribute('data-visible')).toBe('false')

        // 关闭态口径：库常驻挂载 + data-visible 控制可见性；断言面板关闭且结构仍完整
        expect(document.querySelector('.nue-dropdown')?.getAttribute('data-visible')).toBe('false')
        expect(panel()?.textContent).toContain('从未同步')
        expect(panel()?.querySelector('button.nue-button')).toBeTruthy()
        // C16：@close + nextTick 归还焦点
        expect(document.activeElement).toBe(button)
    })

    it('面板按类别分区：主信息/待处理/冲突/错误 为独立区域，计数为横向 chips', async () => {
        await openWithPanel()
        status().value = {
            ...status().value,
            pendingCount: 3,
            failedCount: 1,
            conflictCount: 2,
            lastError: 'boom'
        }
        await nextTick()

        const titles = Array.from(
            document.querySelectorAll<HTMLElement>('.sync-panel__section-title')
        ).map((el) => el.textContent?.trim() ?? '')
        // §4.8：首行改为主信息（时间 + 立即同步），不再带「概览」标题
        expect(titles).toEqual(expect.arrayContaining(['待处理', '冲突', '错误']))
        expect(titles).not.toContain('概览')
        expect(panel()?.querySelector('.sync-panel__main .sync-panel__action')).toBeTruthy()

        // 计数为 chips（同行横向），而非逐行竖排
        const chips = document.querySelectorAll('.sync-panel__chips .sync-panel__chip')
        expect(chips.length).toBe(2)

        // 分区仍以 <li> 为面板直系子节点（P8/C12）
        const directItems = panel()?.querySelectorAll(':scope > li') ?? []
        expect(directItems.length).toBeGreaterThan(0)
        // 同步动作按钮（已随用户调整移入「主信息」行）
        expect(panel()?.querySelector('button.nue-button')).toBeTruthy()
    })

    it('偏好同步失败：面板显示计数 + 弹出可见提示（T136 GAP-2 / AC3-04 / AC4-04）', async () => {
        createHost()
        mountBar()
        await settle()
        openPanel()
        await settle()

        status().value = { ...status().value, preferenceFailedCount: 2 }
        await nextTick()

        // 状态面消费方：面板行（AC3-04）
        expect(panelText()).toContain('偏好同步失败 2 项')
        // 可见提示（AC4-04：不静默吞）
        expect(document.querySelector('.nue-message')?.textContent).toContain('偏好同步失败 2 项')
    })

    it('冲突计数：面板新增「冲突 N」行；仅计数可见、不改业务 pending/failed 行（PS-14 / ADR R-05）', async () => {
        await openWithPanel()

        // 基线：无冲突 ⇒ 不渲染冲突行
        expect(panelText()).not.toContain('冲突')

        // 冲突 > 0 ⇒ 行可见且含 N；业务计数各行独立呈现
        status().value = { ...status().value, pendingCount: 3, failedCount: 1, conflictCount: 2 }
        await nextTick()
        expect(panelText()).toContain('2 项待确认')
        expect(panelText()).toContain('待推送 3')
        expect(panelText()).toContain('失败 1')

        // 负向（ADR R-05 明列）：仅 conflictCount 变化，不得影响 pendingCount/failedCount 行
        status().value = { ...status().value, conflictCount: 5 }
        await nextTick()
        expect(panelText()).toContain('5 项待确认')
        expect(panelText()).not.toContain('2 项待确认')
        expect(panelText()).toContain('待推送 3')
        expect(panelText()).toContain('失败 1')

        // 归零 ⇒ 行移除（v-if）
        status().value = { ...status().value, conflictCount: 0 }
        await nextTick()
        expect(panelText()).not.toContain('冲突')
        expect(panelText()).toContain('待推送 3')
        expect(panelText()).toContain('失败 1')
    })

    it('三态文案：从未同步 / 同步中 / 失败+计数', async () => {
        createHost()
        mountBar()
        await settle()
        openPanel()
        await settle()

        // ① 从未同步（AC-06 zh）
        expect(panelText()).toContain('从未同步')
        expect(liveSummary()).toBe('') // 无同步中、无失败 → 摘要为空

        // ② 同步中：首行文案 + 轨道按钮 loading ⇒ disabled（AC-04 预期行为）
        status().value = { ...status().value, syncing: true }
        await nextTick()
        expect(panelText()).toContain('同步中')
        expect(railButton()?.disabled).toBe(true)
        expect(liveSummary()).toBe('同步中…')

        // ③ 失败 + 计数 + 错误摘要（title 全文、文本插值、无 v-html）
        status().value = {
            ...defaultStatus(),
            lastSyncAt: '2026-09-10T10:00:00.000Z',
            pendingCount: 2,
            failedCount: 1,
            lastError: 'Sync failed: boom'
        }
        await nextTick()
        expect(railButton()?.disabled).toBe(false)
        expect(panelText()).toContain('待推送 2')
        expect(panelText()).toContain('失败 1')
        expect(panelText()).toContain('上次同步')
        // 错误行：以 title 全文定位，断言全文/无子元素（禁 v-html）
        const error = document.querySelector<HTMLElement>('[title="Sync failed: boom"]')
        expect(error?.getAttribute('title')).toBe('Sync failed: boom')
        expect(error?.textContent).toContain('Sync failed: boom')
        expect(error?.querySelector('*')).toBeNull()
        // 活动区域只播摘要：只有「失败 N」，不含 lastError 全文
        expect(liveSummary()).toBe('失败 1')
        expect(liveSummary()).not.toContain('Sync failed: boom')

        // ④ AC-06 en：文案随 locale 本地化（t 在渲染期读取 locale，组件重渲染）
        setLocale('en-US')
        status().value = { ...status().value, syncing: false, lastSyncAt: null }
        await nextTick()
        expect(panelText()).toContain('Never synced')
        setLocale('zh-CN')
    })
})

describe('SyncStatusBar - 数据可信度指示（ADR D-4 / D-5）', () => {
    it('syncTimeSource=mirrorPulledAt：首行取 mirrorPulledAt（web），lastSyncAt 不参与', async () => {
        await openWithPanel({ syncTimeSource: 'mirrorPulledAt' })

        const lastSyncAt = '2026-09-10T10:00:00.000Z'
        const mirrorPulledAt = '2026-09-23T07:30:00.000Z'
        status().value = { ...status().value, lastSyncAt, mirrorPulledAt }
        await nextTick()

        const expected = new Date(mirrorPulledAt).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit'
        })
        const other = new Date(lastSyncAt).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit'
        })
        expect(expected).not.toBe(other)
        expect(panelText()).toContain(`上次同步 ${expected}`)
        expect(panelText()).not.toContain(`上次同步 ${other}`)
    })

    it('角标取值（通道③）：alert（不完整·触顶）> warn（离线·有镜像）> 无', async () => {
        await openWithPanel()
        expect(badge()).toBe('')

        // 离线 + 无镜像 ⇒ 不完整 ⇒ alert
        setOffline(true)
        await nextTick()
        expect(badge()).toBe('is-data-alert')

        // 离线 + 有镜像（未触顶）⇒ warn
        status().value = { ...status().value, mirrorPulledAt: '2026-09-23T07:30:00.000Z' }
        await nextTick()
        expect(badge()).toBe('is-data-warn')

        // 在线 + 触顶 ⇒ 触顶独立驱动 alert（freshness 恒 'updated'）
        resetReadOnlyForTest()
        status().value = { ...status().value, mirrorTruncated: true }
        await nextTick()
        expect(badge()).toBe('is-data-alert')

        // 在线 + 完整 ⇒ 无
        status().value = { ...status().value, mirrorTruncated: false }
        await nextTick()
        expect(badge()).toBe('')
    })

    it('aria-label（通道④）：常态逐字不变，异常态追加状态短语（既有键拼接）', async () => {
        await openWithPanel()
        expect(ariaLabel()).toBe('同步')

        // 离线 + 无镜像 ⇒ 「同步 · 尚未同步完成，数据可能不完整」
        setOffline(true)
        await nextTick()
        expect(ariaLabel()).toBe('同步 · 尚未同步完成，数据可能不完整')

        // 在线 + 触顶 ⇒ 「同步 · 任务数量超过同步上限，仅显示部分数据」（通用文案，不编造 N）
        resetReadOnlyForTest()
        status().value = { ...status().value, mirrorTruncated: true }
        await nextTick()
        expect(ariaLabel()).toBe('同步 · 任务数量超过同步上限，仅显示部分数据')

        // 离线 + 有镜像 ⇒ 「同步 · 可能不是最新」
        setOffline(true)
        status().value = {
            ...status().value,
            mirrorTruncated: false,
            mirrorPulledAt: '2026-09-23T07:30:00.000Z'
        }
        await nextTick()
        expect(ariaLabel()).toBe('同步 · 可能不是最新')
    })

    it('live region 新增档：数据不完整·触顶播 incomplete 摘要（同步中优先）', async () => {
        await openWithPanel()
        expect(liveSummary()).toBe('')

        setOffline(true)
        await nextTick()
        expect(liveSummary()).toBe('尚未同步完成，数据可能不完整')

        // 在线 + 触顶 ⇒ 同档（摘要用 incomplete 文案）
        resetReadOnlyForTest()
        status().value = { ...status().value, mirrorTruncated: true }
        await nextTick()
        expect(liveSummary()).toBe('尚未同步完成，数据可能不完整')

        // 同步中优先（既有档不变）
        status().value = { ...status().value, syncing: true }
        await nextTick()
        expect(liveSummary()).toBe('同步中…')
    })

    it('AC8：离线 + 有镜像 ⇒ 面板 ②「数据截至 X」+「可能不是最新」；负向无 null/1970', async () => {
        await openWithPanel()
        setOffline(true)
        status().value = { ...status().value, mirrorPulledAt: '2026-09-23T07:30:00.000Z' }
        await nextTick()

        const text = panelText()
        expect(text).toContain('离线模式 · 数据截至')
        expect(text).toContain('可能不是最新')
        expect(text).not.toContain('null')
        expect(text).not.toContain('Invalid Date')
        expect(text).not.toContain('1970')
    })

    it('AC9：离线 + 无镜像 ⇒ 面板 ③ 引导联网；不得显示「截至」或「数据丢失」', async () => {
        await openWithPanel()
        setOffline(true)
        await nextTick()

        const text = panelText()
        expect(text).toContain('尚未同步完成，数据可能不完整')
        expect(text).toContain('请连接网络后重试')
        expect(text).not.toContain('数据截至')
        expect(text).not.toContain('数据丢失')
        expect(text).not.toContain('null')
        expect(text).not.toContain('1970')
    })

    it('在线且无告警 ⇒ 面板无 ②③④⑤ 行（①「已更新」退役，顶部零挂载）', async () => {
        await openWithPanel()
        status().value = { ...status().value, mirrorPulledAt: '2026-09-23T07:30:00.000Z' }
        await nextTick()

        const text = panelText()
        expect(text).not.toContain('已更新')
        expect(text).not.toContain('数据截至')
        expect(text).not.toContain('尚未同步完成')
        expect(text).not.toContain('正在加载更多')
        expect(text).not.toContain('同步上限')
    })

    it('覆盖度：未扫完（瞬态）与触顶（常驻）为两条独立提示，不合并', async () => {
        await openWithPanel()
        setOffline(true)
        status().value = {
            ...status().value,
            mirrorPulledAt: '2026-09-23T07:30:00.000Z',
            syncing: true,
            mirrorTruncated: true
        }
        await nextTick()

        const text = panelText()
        expect(text).toContain('正在加载更多…')
        expect(text).toContain('同步上限')
        // 两条独立文本节点（不合并成一条）
        expect(text.indexOf('正在加载更多…')).not.toBe(text.indexOf('同步上限'))
    })

    it('触顶且镜像已有实际加载数 ⇒「已加载 N 条，仍有更多未加载」（不编造上限）', async () => {
        await openWithPanel()
        setOffline(true)
        status().value = { ...status().value, mirrorTruncated: true }
        loadedCount().value = 200
        await nextTick()

        expect(panelText()).toContain('已加载 200 条，仍有更多未加载')
    })

    it('触顶但取不到实际加载数（0）⇒ 退回通用文案', async () => {
        await openWithPanel()
        setOffline(true)
        status().value = { ...status().value, mirrorTruncated: true }
        loadedCount().value = 0
        await nextTick()

        expect(panelText()).toContain('同步上限')
        expect(panelText()).not.toContain('已加载 0 条')
    })

    it('在线 + 触顶 ⇒ alert 角标 + ⑤ 行（无 ②③ 行）', async () => {
        await openWithPanel()
        status().value = { ...status().value, mirrorTruncated: true }
        loadedCount().value = 200
        await nextTick()

        expect(badge()).toBe('is-data-alert')
        expect(panelText()).toContain('已加载 200 条，仍有更多未加载')
        expect(panelText()).not.toContain('数据截至')
        expect(panelText()).not.toContain('尚未同步完成')
    })

    it('离线 + 有镜像 ⇒ warn 角标 + ② 行（含「数据截至 X」）', async () => {
        await openWithPanel()
        setOffline(true)
        status().value = { ...status().value, mirrorPulledAt: '2026-09-23T07:30:00.000Z' }
        await nextTick()

        expect(badge()).toBe('is-data-warn')
        expect(panelText()).toContain('离线模式 · 数据截至')
        expect(panelText()).toContain('可能不是最新')
    })

    it('离线进入 flag 与网络离线同口径（单一判定 isReadOnly）', async () => {
        await openWithPanel()
        setOfflineEntryActive(true)
        await nextTick()

        expect(badge()).toBe('is-data-alert')
        expect(ariaLabel()).toBe('同步 · 尚未同步完成，数据可能不完整')
    })
})

describe('T471 同步面板诊断条目（droppedFields 消费）', () => {
    it('有字段漂移 ⇒ 渲染信息级诊断；文案说人话、不露内部键名', async () => {
        status().value = { ...defaultStatus(), droppedFieldCount: 2 }
        await openWithPanel()

        const text = panelText()
        expect(text).toContain('诊断')
        expect(text).toContain('有 2 项改动未能完整同步')
        // ⛔ 不暴露内部键名/事件名（C 端原则）
        for (const token of [
            'droppedFields',
            'icon',
            'sortId',
            'deletedAt',
            'attachments',
            'isTopUp',
            'totalDuration'
        ]) {
            expect(text).not.toContain(token)
        }
    })

    it('无字段漂移 ⇒ 不渲染诊断条目', async () => {
        await openWithPanel()
        expect(panelText()).not.toContain('诊断')
    })
})

/**
 * T522 抽屉变体：一行工具带内的「图标 + 短文字」（PRD `docs/prds/2026-10-22-drawer-tools-row.md`）
 * @description AC2（四态不展开即可见 + 颜色/符号/文字三通道）· AC4（rail 变体零变化）·
 *              AC6 ①（文案单一来源：`drawerStatusText` 同时供视觉文字与 aria-label）。
 */
describe('SyncStatusBar - T522 抽屉变体：可见状态文字', () => {
    /** 建抽屉变体宿主（工具带注入点，variant = drawer） */
    const createDrawerHost = (): HTMLElement => {
        const host = document.createElement('div')
        host.id = 'AppAsideDrawerBottomSlot'
        document.body.appendChild(host)
        bindRailBottomHost(host, 'drawer')
        return host
    }

    /** 可见状态文字（rail 变体无文字节点 ⇒ ''） */
    const visibleText = (): string =>
        document.querySelector('.sync-rail-btn .nue-button__text')?.textContent?.trim() ?? ''

    /** 触发器图标名（三通道里的「符号」；同步中由 loading 接管） */
    const triggerIcon = (): string =>
        document
            .querySelector('.sync-rail-btn .nue-button__icon')
            ?.className.match(/icon-([a-z0-9-]+)/)?.[1] ?? ''

    it('AC2 / AC6 ①：四态文字 + 图标形态 + 颜色类，且 aria-label 含同一来源文案', async () => {
        createDrawerHost()
        mountBar()
        await settle()

        // ① 从未同步（常态：循环箭头 + 次要文字色）
        expect(visibleText()).toBe('从未同步')
        expect(triggerIcon()).toBe('ntd-sync2')
        expect(railButton()?.className).not.toContain('is-pending')
        expect(ariaLabel()).toContain(visibleText())

        // ② 同步中（loading 接管图标 ⇒ 只断言文字 + aria 同源）
        status().value = { ...status().value, syncing: true }
        await nextTick()
        expect(visibleText()).toBe('同步中…')
        expect(ariaLabel()).toContain(visibleText())

        // ③ 待推送 N（符号不变形：颜色 + 文字承担；图标仍是循环箭头）
        status().value = { ...defaultStatus(), pendingCount: 2 }
        await nextTick()
        expect(visibleText()).toBe('待推送 2')
        expect(triggerIcon()).toBe('ntd-sync2')
        expect(railButton()?.className).toContain('is-pending')
        expect(ariaLabel()).toContain(visibleText())

        // ④ 失败 N：优先于待推送（符号 = 断链 + 错误色类）
        status().value = { ...status().value, failedCount: 1 }
        await nextTick()
        expect(visibleText()).toBe('失败 1')
        expect(triggerIcon()).toBe('ntd-disconnect')
        expect(railButton()?.className).toContain('is-failed')
        expect(ariaLabel()).toContain(visibleText())

        // ⑤ 常态：上次同步 HH:MM
        const iso = '2026-09-10T10:00:00.000Z'
        const time = new Date(iso).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit'
        })
        status().value = { ...defaultStatus(), lastSyncAt: iso }
        await nextTick()
        expect(visibleText()).toBe(`上次同步 ${time}`)
        expect(triggerIcon()).toBe('ntd-sync2')
        expect(ariaLabel()).toContain(visibleText())
    })

    it('不变量 1：短文字只是视觉精简 —— aria-label 仍带完整状态与既有数据可信度短语', async () => {
        createDrawerHost()
        mountBar()
        await settle()

        status().value = { ...status().value, mirrorTruncated: true }
        await nextTick()

        // 视觉仍为短形态（数据短语不挤进抽屉文字）
        expect(visibleText()).toBe('从未同步')
        expect(ariaLabel()).toContain('同步')
        expect(ariaLabel()).toContain(visibleText())
        expect(ariaLabel()).toContain('任务数量超过同步上限')
    })

    it('T522-R1：paused 但待推送为 0 ⇒ 不写「待推送 0」，落常态文案（颜色不变仍由 statusTheme 决定）', async () => {
        createDrawerHost()
        mountBar()
        await settle()

        const iso = '2026-09-10T10:00:00.000Z'
        const time = new Date(iso).toLocaleTimeString('zh-CN', {
            hour: '2-digit',
            minute: '2-digit'
        })

        // paused && pendingCount === 0 ⇒ 常态文案（上次同步时间），不得出现「待推送」
        status().value = { ...defaultStatus(), paused: true, lastSyncAt: iso }
        await nextTick()
        expect(visibleText()).toBe(`上次同步 ${time}`)
        expect(visibleText()).not.toContain('待推送')
        // 颜色仍走 rail 共用的 statusTheme（amber），此处不改（AC4）
        expect(railButton()?.className).toContain('is-pending')
        expect(ariaLabel()).toContain(visibleText())

        // paused && 从未同步 ⇒ 落「从未同步」（仍不得出现「待推送」）
        status().value = { ...defaultStatus(), paused: true }
        await nextTick()
        expect(visibleText()).toBe('从未同步')
        expect(visibleText()).not.toContain('待推送')

        // 回归：paused && pendingCount > 0 仍显示「待推送 N」
        status().value = { ...defaultStatus(), paused: true, pendingCount: 2 }
        await nextTick()
        expect(visibleText()).toBe('待推送 2')
    })

    it('T522-R1：rail 侧同一场景（paused && 0）aria-label 逐字不变', async () => {
        createHost()
        mountBar()
        await settle()

        status().value = { ...defaultStatus(), paused: true }
        await nextTick()
        expect(ariaLabel()).toBe('同步')
        expect(visibleText()).toBe('')
    })

    it('AC4：rail 变体零变化 —— 无可见文字、图标恒 ntd-sync2、aria-label 逐字不变', async () => {
        createHost()
        mountBar()
        await settle()

        status().value = { ...defaultStatus(), pendingCount: 2, failedCount: 1 }
        await nextTick()

        expect(visibleText()).toBe('')
        expect(railButton()?.textContent?.trim()).toBe('')
        expect(triggerIcon()).toBe('ntd-sync2')
        expect(ariaLabel()).toBe('同步')
    })
})
/**
 * DESIGN §5.4 同步状态面板视觉整理（T659 追加）
 * @description 目标：C 端状态面板（非设置表）—— 留白分区（无分隔线）、首行主信息、正常态不铺空分区、
 *              柔和计数胶囊、冲突入口可点行、hover 只弱变化、长内容限高内滚。
 *              ⛔ 不涉及任何同步语义（计数/状态判定/按钮动作）；样式断言按源文本核（jsdom 不应用 scoped 样式）。
 * @see DESIGN.md §5.4（用户 2026-11-04「美化一下同步状态的下拉列表」）
 */
describe('SyncStatusBar - DESIGN §5.4 面板视觉整理', () => {
    /** 面板分区（直系 <li>，P8/C12 不变） */
    const sections = (): HTMLElement[] =>
        Array.from(panel()?.querySelectorAll<HTMLElement>(':scope > li.sync-panel__section') ?? [])

    it('正常态：只显示「时间 + 立即同步 + 数据已是最新」，不渲染空分区/空标题/空胶囊', async () => {
        await openWithPanel()
        status().value = { ...defaultStatus(), lastSyncAt: '2026-11-04T10:00:00.000Z' }
        await nextTick()

        // ① 只有一个分区（主信息），空分区一律不铺
        expect(sections().length).toBe(1)
        expect(panel()?.querySelectorAll('.sync-panel__section-title').length).toBe(0)
        expect(panel()?.querySelectorAll('.sync-panel__chip').length).toBe(0)

        // ② 首行 = 主信息：时间（正文色类）+ 立即同步（右对齐由样式承载）
        expect(
            panel()?.querySelector('.sync-panel__main .sync-panel__time')?.textContent
        ).toContain('上次同步')
        expect(
            panel()?.querySelector('.sync-panel__main button.nue-button')?.textContent
        ).toContain('立即同步')

        // ③ 一句话「数据已是最新」
        expect(panel()?.querySelector('.sync-panel__hint')?.textContent?.trim()).toBe(
            '数据已是最新'
        )

        // ④ DEF-138：同步中该句**常显**（旧行为「同步中消失」正是抖动来源之一）
        status().value = { ...status().value, syncing: true }
        await nextTick()
        expect(panel()?.querySelector('.sync-panel__hint')?.textContent?.trim()).toBe(
            '数据已是最新'
        )

        // ⑤ 异常出现即恢复分区（不与正常态互串）
        status().value = { ...defaultStatus(), pendingCount: 1 }
        await nextTick()
        expect(panel()?.querySelector('.sync-panel__hint')).toBeNull()
        expect(sections().length).toBe(2)
    })

    it('异常态：仅渲染有内容的分区，且每个分区都有标题（无空标题）', async () => {
        await openWithPanel()
        status().value = { ...status().value, pendingCount: 2, lastError: '拉取失败：网络错误' }
        await nextTick()

        const rendered = sections()
        // 主信息 + 待处理 + 错误
        expect(rendered.length).toBe(3)
        for (const section of rendered.slice(1)) {
            expect(
                section.querySelector('.sync-panel__section-title')?.textContent?.trim()
            ).toBeTruthy()
        }
    })

    it('计数胶囊：待推送 warning / 失败与偏好失败 error（语义类，源级 1px 语义边框 + 语义文字色）', async () => {
        await openWithPanel()
        status().value = {
            ...status().value,
            pendingCount: 2,
            failedCount: 1,
            preferenceFailedCount: 3
        }
        await nextTick()

        const chips = Array.from(panel()?.querySelectorAll<HTMLElement>('.sync-panel__chip') ?? [])
        const chipByText = (needle: string): HTMLElement | undefined =>
            chips.find((chip) => (chip.textContent ?? '').includes(needle))

        expect(chipByText('待推送 2')?.classList.contains('is-warning')).toBe(true)
        expect(chipByText('失败 1')?.classList.contains('is-error')).toBe(true)
        expect(chipByText('偏好同步失败 3')?.classList.contains('is-error')).toBe(true)

        // 样式契约（源级）：淡底 + 语义文字色 + 1px 语义边框（文本 90 档 / 边框 60 档）
        const css = componentSource()
        expect(css).toMatch(
            /\.sync-panel__chip\.is-warning\s*\{[^}]*border-color:\s*var\(--nue-warning-color-60\)[^}]*color:\s*var\(--nue-warning-color-90\)/
        )
        expect(css).toMatch(
            /\.sync-panel__chip\.is-error\s*\{[^}]*border-color:\s*var\(--nue-error-color-60\)[^}]*color:\s*var\(--nue-error-color-90\)/
        )
    })

    it('冲突入口：整行可点的原生 button（计数 + 对话框语义 + 可聚焦），点击区 ≥40px（源级）', async () => {
        await openWithPanel()
        status().value = { ...status().value, conflictCount: 2 }
        await nextTick()

        const entry = panel()?.querySelector<HTMLButtonElement>('button.sync-conflict-entry')
        expect(entry).toBeTruthy()
        expect(entry?.tagName).toBe('BUTTON')
        expect(entry?.getAttribute('type')).toBe('button')
        expect(entry?.getAttribute('aria-haspopup')).toBe('dialog')
        expect(entry?.textContent).toContain('2 项待确认')
        entry?.focus()
        expect(document.activeElement).toBe(entry)

        // 点击区底线（§3：≥40px）由 `--nue-box-size-md`（2.5rem = 40px）承载
        expect(componentSource()).toMatch(
            /\.sync-panel__row\s*\{[^}]*min-height:\s*var\(--nue-box-size-md\)/
        )
    })

    it('错误摘要：2 行截断（clamped=2）+ title 全文，文案不截断语义', async () => {
        const message = '推送失败：部分数据未确认（第 2 行会在此处截断，完整文本仅在 title 里）'
        await openWithPanel()
        status().value = { ...status().value, lastError: message }
        await nextTick()

        const error = panel()?.querySelector<HTMLElement>(`[title="${message}"]`)
        expect(error).toBeTruthy()
        expect(error?.classList.contains('nue-text--clamped')).toBe(true)
        expect(error?.getAttribute('style') ?? '').toContain('--nue-text-clamped-lines: 2')
        // 文本节点仍是全文（截断由样式承载，不裁剪数据）
        expect(error?.textContent?.trim()).toBe(message)
    })

    it('样式契约（源级）：分区只用留白（无 border-top）· 面板 60vh 内滚 · hover 只弱背景 · 窄屏规格不变', () => {
        const css = componentSource()

        // ① 去「设置表」气质：分区之间只留白，删掉 1px 分隔线
        expect(css).not.toContain('border-top')
        expect(css).toMatch(
            /\.sync-panel__section\s*\+\s*\.sync-panel__section\s*\{[^}]*margin-top:\s*var\(--nue-gap-sm\)/
        )
        // ② 长内容：整体限高 + 内部滚动（不撑破视口）
        expect(css).toMatch(/\.nue-dropdown--sync-panel\s*\{[^}]*max-height:\s*60vh/)
        expect(css).toMatch(/\.nue-dropdown--sync-panel\s*\{[^}]*overflow-y:\s*auto/)
        // ③ 可点行 hover 只做背景弱变化（不加边框 / 阴影）
        const hoverRule = css.match(/\.sync-panel__row:hover\s*\{[^}]*\}/)?.[0] ?? ''
        expect(hoverRule).toContain('background-color:')
        expect(hoverRule).not.toMatch(/border|box-shadow/)
        // ④ 窄屏 ≤445px：宽度仍 15rem、字号不缩小、分区间距不变（该块内无字号/间距覆盖）
        const narrowIndex = css.indexOf('@media screen and (max-width: 445px)')
        expect(narrowIndex).toBeGreaterThan(-1)
        const narrowBlock = css.slice(narrowIndex)
        expect(narrowBlock).toContain('max-width: 15rem')
        expect(narrowBlock).not.toContain('font-size')
        expect(narrowBlock).not.toContain('margin-top')
        // ⑤ 动效降级
        expect(css).toContain('prefers-reduced-motion: reduce')
    })
})
/**
 * DEF-138 同步中面板抖动（用户走查：「加载的时候会抖动…能不能加载的时候保持其他内容常显」）
 * @description 三条叠加根因：① 数据层 `beginRun()` 在运行开始清空 `lastError`（ADR D-2 语义**不动**）
 *              ⇒ 展示层保留上一轮摘要并标注来源；② `allGood` 含 `!syncing` ⇒ 正常态那句忽隐忽现；
 *              ③ 「立即同步」按钮 loading 换图标导致右缘位移 ⇒ 定宽占位；
 *              ④ 普通同步会凭空多出「数据」分区（`coverage.loadingMore === syncing`）⇒ ④ 仅在镜像触顶时出现。
 *              只做展示层稳定化，**不改** `beginRun`/`endRun`、计数与状态判定。
 */
describe('SyncStatusBar - DEF-138 同步中内容常显（抖动消除）', () => {
    /** 分区标题（去掉标题内「· 上次同步」来源标注，只比分区语义名） */
    const sectionTitles = (): string[] =>
        Array.from(panel()?.querySelectorAll<HTMLElement>('.sync-panel__section-title') ?? []).map(
            (el) => (el.firstChild?.textContent ?? '').trim()
        )
    const sections = (): HTMLElement[] =>
        Array.from(panel()?.querySelectorAll<HTMLElement>(':scope > li.sync-panel__section') ?? [])

    it('① 运行开始（数据层清空 lastError）⇒ 分区集合/数量不变，错误区沿用上次摘要并标注「上次同步」', async () => {
        await openWithPanel()
        status().value = {
            ...status().value,
            lastSyncAt: '2026-11-05T01:00:00.000Z',
            // 在线 + 完整镜像 ⇒ freshness=updated（否则「数据」分区本就该在场，与本次修法无关）
            mirrorPulledAt: '2026-11-05T00:30:00.000Z',
            lastError: '拉取失败：网络错误'
        }
        await nextTick()
        const titleBefore = sectionTitles()
        const countBefore = sections().length
        expect(titleBefore).toEqual(['错误'])

        // beginRun：清空错误 + syncing=true（数据层语义逐字不动）
        status().value = { ...status().value, syncing: true, lastError: null }
        await nextTick()

        expect(sectionTitles()).toEqual(titleBefore)
        expect(sections().length).toBe(countBefore)
        expect(panelText()).toContain('拉取失败：网络错误')
        expect(panel()?.querySelector('.sync-panel__section-note')?.textContent?.trim()).toBe(
            '· 上次同步'
        )

        // 本轮报出新错 ⇒ 换成新摘要，且不再标注来源
        status().value = { ...status().value, lastError: '推送失败：网络错误' }
        await nextTick()
        expect(panelText()).toContain('推送失败：网络错误')
        expect(panelText()).not.toContain('拉取失败：网络错误')
        expect(panel()?.querySelector('.sync-panel__section-note')).toBeNull()
    })

    it('② 同步中正常态那句「数据已是最新」常显（不再随运行消失）', async () => {
        await openWithPanel()
        status().value = {
            ...defaultStatus(),
            lastSyncAt: '2026-11-05T01:00:00.000Z',
            mirrorPulledAt: '2026-11-05T00:30:00.000Z'
        }
        await nextTick()
        expect(panel()?.querySelector('.sync-panel__hint')).toBeTruthy()

        status().value = { ...status().value, syncing: true }
        await nextTick()
        expect(panel()?.querySelector('.sync-panel__hint')?.textContent?.trim()).toBe(
            '数据已是最新'
        )
        // 普通同步不凭空多出分区（④ 仅在镜像触顶时随 ⑤ 出现）
        expect(sections().length).toBe(1)
        expect(panelText()).not.toContain('正在加载更多')
    })

    it('③ 动作按钮定宽占位：loading 与 idle 均保留图标盒（源级 min-width）', async () => {
        await openWithPanel()
        expect(panel()?.querySelector('.sync-panel__action .nue-button__icon')).toBeTruthy()

        manualSyncing().value = true
        await nextTick()
        expect(panel()?.querySelector('.sync-panel__action .nue-button__icon')).toBeTruthy()
        expect(panel()?.querySelector('.sync-panel__action')?.textContent).toContain('立即同步')

        expect(componentSource()).toMatch(/\.sync-panel__action\s*\{[^}]*min-width:\s*[^;]+;/)
        expect(componentSource()).toMatch(/\.sync-panel__action\s*\{[^}]*flex:\s*none;/)
        manualSyncing().value = false
        await nextTick()
    })

    it('④ 运行成功收尾 ⇒ 错误区移除（允许这一次收敛）', async () => {
        await openWithPanel()
        status().value = {
            ...status().value,
            lastSyncAt: '2026-11-05T01:00:00.000Z',
            // 在线 + 完整镜像 ⇒ freshness=updated（否则「数据」分区本就该在场，与本次修法无关）
            mirrorPulledAt: '2026-11-05T00:30:00.000Z',
            lastError: '拉取失败：网络错误'
        }
        await nextTick()
        // 运行开始（清空错误，沿用缓存）
        status().value = { ...status().value, syncing: true, lastError: null }
        await nextTick()
        // 主信息分区恒在 + 错误分区沿用上次摘要
        expect(sections().length).toBe(2)
        expect(sectionTitles()).toEqual(['错误'])
        expect(panel()?.querySelector('.sync-panel__section-note')).toBeTruthy()

        // 运行成功结束（endRun：syncing=false 且仍无错误）⇒ 缓存过期、分区移除、正常态回来
        status().value = { ...status().value, syncing: false }
        await nextTick()
        expect(sections().length).toBe(1)
        expect(sectionTitles()).toEqual([])
        expect(panelText()).not.toContain('拉取失败：网络错误')
        expect(panel()?.querySelector('.sync-panel__hint')).toBeTruthy()
    })

    it('⑤ 触顶镜像下的 ④⑤ 组合语义不变（未扫完 + 同步上限仍同时出现）', async () => {
        await openWithPanel()
        status().value = {
            ...status().value,
            syncing: true,
            mirrorTruncated: true,
            mirrorPulledAt: '2026-11-05T01:00:00.000Z'
        }
        await nextTick()
        const text = panelText()
        expect(text).toContain('正在加载更多…')
        expect(text).toContain('同步上限')
        // 数据分区在场时也不影响既有的错误/正常态判定
        expect(panel()?.querySelector('.sync-panel__hint')).toBeNull()
    })
})