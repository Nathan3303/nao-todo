<script setup lang="ts">
/**
 * 同步状态（SHELL-02：并入主侧栏 70px 轨道底部、齿轮上方）
 * @description 轨道按钮 = tooltip「同步」+ refresh 图标（管线着色）+ 数据可信度角标（伪元素圆点），
 *              点击展开 NueDropdown 面板：首行时间、②离线·有镜像 / ③尚未同步完成、
 *              待推送 N、失败 N、错误摘要（2 行截断 + title 全文）、④正在加载更多 / ⑤触顶、
 *              概览「立即同步」。宿主为侧栏底部注入点（SHELL-02 rail / T521 抽屉工具区，
 *              两变体共用同一注册表、同一时刻仅一个宿主），宿主缺失（非 index 路由等）
 *              即整体不渲染，无悬浮层回落。
 *
 *              T115b/r7：②③④⑤ 全部由内容区顶部条迁入本面板（顶部零挂载）；面板根为库渲染的 `<ul>`
 *              ⇒ 每行一律 `<li>`（P8 / C12）。
 * @see docs/adr/2026-09-10-shell-02-sync-status-rail-teleport.md（C1–C16 约束与实测证据）
 * @see docs/adr/2026-09-23-two-end-sync-status-unification.md（D-2 数据映射 / D-3 顶部零挂载 / D-4 指示通道）
 */
import { computed, nextTick, ref, watch } from 'vue'
import { NueMessage, type NueDropdown } from 'nue-ui'
import { locale, t } from '@nao-todo/shared/locales'
import {
    formatMirrorPulledAt,
    resolveCoverageHints,
    resolveFreshness,
    useReadOnlyState
} from '@nao-todo/presentation/offline'
import { railBottomHost, railBottomHostVariant } from '@/components/app/aside-v2/rail-host'
import { open as settingsDialogOpen } from '@/components/settings/dialog/state'
import { useConflictUx, useManualSync, useMirrorLoadedCount, useSyncStatus } from '@/hooks'
import ConflictDialog from './conflict-dialog.vue'

defineOptions({ name: 'SyncStatusBar' })

const props = withDefaults(
    defineProps<{
        /**
         * 首行时间来源（T115b 单一来源开关；端差异只出现在端自己的挂载点）
         * @description `'lastSync'`（desktop 默认，逐字不变）= 上次**完全成功**运行（内存态）；
         *              `'mirrorPulledAt'`（web）= 上次**完整拉取**镜像时间（仅完整拉取推进 + 落盘）。
         *              不用「传值」而用「来源开关」，避免 `null` 的哨兵歧义（web「从未拉取」仍落 `sync.neverSynced`）。
         */
        syncTimeSource?: 'lastSync' | 'mirrorPulledAt'
    }>(),
    { syncTimeSource: 'lastSync' }
)

const { status } = useSyncStatus()
const { syncing: manualSyncing, run: runManualSync } = useManualSync()
// `read-only-state.ts` 为 ADR 保留项（兼服务身份域离线闸门 / 离线 UI 角标）；本面板消费的是
// C-60 的「离线」判定（`resolveFreshness({ isOffline })`），非「业务只读」语义（业务 7 域 2A 已撤闸门）⇒ 别名
const { isReadOnly: isOffline } = useReadOnlyState()

/** 触顶文案 N：镜像中实际已加载行数（0 ⇒ 用通用文案，不编造数字） */
const loadedCount = useMirrorLoadedCount()

/** 冲突记账上限（只取只读字段；折叠提示与数据面同一阈值，不直连 infra 常量） */
const { limit: conflictJournalLimit } = useConflictUx()

// @state 面板内容门控（C9：@open 渲染 / @close 移除；不依赖关闭动画 afterClose —— jsdom 无动画不触发）
const panelOpen = ref(false)

// @state 下拉实例（C11 设置对话框开启时收起；C16 焦点归还时定位轨道按钮）
const dropdownRef = ref<InstanceType<typeof NueDropdown> | null>(null)

// @state 冲突对话框开（T338：入口「冲突 N」⇒ 打开对话框：左栏记录 / 右栏 diff）
const conflictDialogOpen = ref(false)
const conflictEntryRowRef = ref<HTMLLIElement | null>(null)

/** T347：焦点归还入口按钮（×/Esc/底部「关闭」三条路径统一走此函数） */
const focusConflictEntry = (): void => {
    conflictEntryRowRef.value?.querySelector('button')?.focus()
}

/**
 * 关闭冲突对话框（T347）：**先**把焦点移回触发按钮（在对话框子树之外）⇒ 后续对话框卸载时
 * 浏览器不会把焦点抛回 body；`watch` 的 nextTick 归还是兜底（jsdom 无动画事件时）。
 */
const closeConflictDialog = (): void => {
    focusConflictEntry()
    conflictDialogOpen.value = false
}

// T338/T347：关闭对话框后把焦点归还触发按钮（兜底；前置归还已覆盖真实浏览器主要竞态）
watch(conflictDialogOpen, (isOpen) => {
    if (!isOpen) void nextTick(focusConflictEntry)
})

// @computed 同步中（含手动触发）
const syncing = computed(() => status.value.syncing || manualSyncing.value)

/**
 * @computed 状态着色修饰（C14/D2，**通道②**：管线健康）
 * @description 三态优先级（**逐字不变，新增数据状态不得插入**）：同步中（loading 图标，不额外着色）>
 *              失败 > 待推送 > 常态。颜色走按钮主题令牌（--nue-button-color），随双主题/暗色自动适配。
 */
const statusTheme = computed(() => {
    if (syncing.value) return ''
    if (status.value.failedCount > 0) return 'is-failed'
    if (status.value.paused || status.value.pendingCount > 0) return 'is-pending'
    return ''
})

// @computed 镜像新鲜度（C-60 判定函数零改动）：'updated' | 'mirror' | 'incomplete'
const freshness = computed(() =>
    resolveFreshness({
        isOffline: isOffline.value,
        mirrorPulledAt: status.value.mirrorPulledAt,
        mirrorTruncated: status.value.mirrorTruncated
    })
)

// @computed 覆盖度提示（④ 未扫完瞬态 / ⑤ 触顶常驻；两条独立，不合并）
const coverage = computed(() =>
    resolveCoverageHints({
        syncing: status.value.syncing,
        mirrorTruncated: status.value.mirrorTruncated
    })
)

// @computed 「数据截至」时间（非法值 ⇒ null ⇒ 面板不渲染时间，落 ③）
const timeText = computed(() => formatMirrorPulledAt(status.value.mirrorPulledAt, locale.value))

// @computed 面板分区可见性（按类别聚合，避免空分区）
// 数据区：新鲜度非 updated（②③）或触顶（④⑤ 同一触发条件：④「未扫完」仅在触顶时出现，DEF-138）
const hasDataSection = computed(() => freshness.value !== 'updated' || coverage.value.truncated)
// 待处理区：暂停/待推送/失败/偏好失败任一 > 0
const hasQueueSection = computed(
    () =>
        status.value.paused ||
        status.value.pendingCount > 0 ||
        status.value.failedCount > 0 ||
        status.value.preferenceFailedCount > 0
)

/**
 * 上次展示过的错误摘要（DEF-138：同步中保留上次结果）
 * @description 数据层 `beginRun()` 按 ADR D-2 在**运行开始**即清空错误（语义**不动**）⇒ 展示层自己
 *              记住「上一轮失败的摘要」，同步中继续显示并标注来源（「上次同步」），避免错误分区
 *              在运行开始/结束时消失再出现（用户走查「加载的时候会抖动」）。
 */
const lastShownError = ref<string | null>(null)

// 本轮出现错误 ⇒ 缓存跟随最新（本次运行的错误总是优先展示）
watch(
    () => status.value.lastError,
    (message) => {
        if (message) lastShownError.value = message
    },
    { immediate: true }
)

// 运行收敛（DEF-138 ④）：同步结束仍无错误 ⇒ 上一轮结果已过期，清缓存（此后错误分区才移除；
// 这是唯一允许的一次高度变化）
watch(
    () => status.value.syncing,
    (isSyncing, wasSyncing) => {
        if (wasSyncing && !isSyncing && !status.value.lastError) lastShownError.value = null
    }
)

/** 面板展示的错误摘要：本轮有错 ⇒ 本轮的；运行中本轮尚未出错 ⇒ 上一轮缓存的 */
const displayError = computed(() => status.value.lastError ?? lastShownError.value)

/** 展示的是「上一轮」的错误（仅运行中可能成立；运行结束即收敛） */
const errorCarriedOver = computed(() => !status.value.lastError && lastShownError.value !== null)

/**
 * @computed 正常态（DESIGN §5.4 / DEF-138）：无可展示的数据/待处理/冲突/错误/诊断
 * @description 正常态**不铺空分区**：面板只显示「时间 + 立即同步 + 一句『数据已是最新』」。
 *              同步中**同样常显**（去掉 `!syncing`）—— 否则该句会在运行开始/结束时忽隐忽现，
 *              面板高度与分区数跟着跳（用户走查 DEF-138「加载时会抖动」）。
 */
const allGood = computed(
    () =>
        !hasDataSection.value &&
        !hasQueueSection.value &&
        status.value.conflictCount === 0 &&
        !displayError.value &&
        status.value.droppedFieldCount === 0
)

/**
 * @computed 数据可信度角标（**通道③**，ADR D-4；与通道② 正交、同时呈现）
 * @description 优先级：alert（不完整 或 触顶）> warn（离线·有镜像）> 无。
 *              「同步中」不吞角标（R2）；触顶在**在线**时亦独立成立（freshness 恒 updated）。
 */
const dataBadgeClass = computed(() => {
    if (freshness.value === 'incomplete' || status.value.mirrorTruncated) return 'is-data-alert'
    if (freshness.value === 'mirror') return 'is-data-warn'
    return ''
})

/** @computed 数据可信度状态短语（**通道④**，由既有 i18n 键拼接，不新增键） */
const dataStatusText = computed(() => {
    if (freshness.value === 'incomplete' || status.value.mirrorTruncated) {
        return status.value.mirrorTruncated
            ? t('offline.coverage.truncatedGeneric')
            : t('offline.freshness.incomplete')
    }
    if (freshness.value === 'mirror') return t('offline.freshness.mirrorHint')
    return ''
})

/** @computed 轨道按钮可访问名 / tooltip：常态逐字不变（`sync.title`），异常态追加状态短语 */
const statusText = computed(() =>
    dataStatusText.value ? `${t('sync.title')} · ${dataStatusText.value}` : t('sync.title')
)

/** @computed 宿主是否为抽屉变体（T522：抽屉工具带「图标 + 短文字」，rail 逐字不变） */
const isDrawerHost = computed(() => railBottomHostVariant.value === 'drawer')

/**
 * @computed 抽屉变体的可见短文字（T522；**只复用既有 `sync.*` 键**，不新增键）
 * @description 优先级与 `statusTheme` 逐项一致（同步中 > 失败 > 待推送 > 常态时间）⇒ 颜色 / 符号 / 文字
 *              三通道同源，不出现「文字说失败、图标却是待推送」。此 computed 是抽屉变体文案的唯一来源，
 *              同时供视觉文字与 `aria-label`（AC6 ①）。
 * @remarks 「待推送」只由 **`pendingCount > 0`** 触发：`paused` 但队列为空时写「待推送 0」语义是错的
 *          （暂停 ≠ 有 0 条待推送）⇒ 落入常态文案。颜色由 rail 共用的 `statusTheme` 决定（不在这里改，
 *          AC4 桌面零变化），此时允许「amber 图标 + 常态文字」，因为文字是真相通道。
 */
const drawerStatusText = computed(() => {
    if (syncing.value) return t('sync.syncing')
    if (status.value.failedCount > 0) return t('sync.failed', { count: status.value.failedCount })
    if (status.value.pendingCount > 0)
        return t('sync.pending', { count: status.value.pendingCount })
    return lastSyncText.value
})

/**
 * @computed 抽屉变体图标（三通道里的「符号」，与 `drawerStatusText` 同一优先级）
 * @description 只用既有图标：失败 = 断链（`ntd-disconnect`，轮廓明显不同于循环箭头），
 *              其余 = 循环箭头（`ntd-sync2`；同步中由 loading 旋转 ⇒ 运动形态即符号）。
 *              rail 恒为 `ntd-sync2`（AC4 桌面零变化）。
 */
const drawerIcon = computed(() =>
    !syncing.value && status.value.failedCount > 0 ? 'ntd-disconnect' : 'ntd-sync2'
)

/**
 * @computed 抽屉变体可访问名 = `sync.title` + 短文字 + 数据可信度短语
 * @description 不变量 1（信息不减）：视觉上的短文字只是精简，完整语义仍在 aria-label 与面板内；
 *              短文字本身来自 `drawerStatusText`（单一来源）。
 */
const drawerAriaLabel = computed(() =>
    dataStatusText.value
        ? `${t('sync.title')} · ${drawerStatusText.value} · ${dataStatusText.value}`
        : `${t('sync.title')} · ${drawerStatusText.value}`
)

// @computed 首行文案：从未同步 / 同步中… / 上次同步 HH:mm（时间与计数均为 i18n 命名插值）
const lastSyncText = computed(() => {
    if (syncing.value) return t('sync.syncing')
    const iso =
        props.syncTimeSource === 'mirrorPulledAt'
            ? status.value.mirrorPulledAt
            : status.value.lastSyncAt
    if (!iso) return t('sync.neverSynced')
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return t('sync.neverSynced')
    return t('sync.lastSyncAt', {
        time: date.toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' })
    })
})

// @computed 读屏摘要（NFR：只播同步中/失败计数/数据不完整摘要，不播 lastError 全文与时间/N）
const liveSummary = computed(() => {
    if (syncing.value) return t('sync.syncing')
    if (status.value.failedCount > 0) return t('sync.failed', { count: status.value.failedCount })
    if (freshness.value === 'incomplete' || status.value.mirrorTruncated)
        return t('offline.freshness.incomplete')
    return ''
})

// @helpers 轨道按钮 DOM（下拉根内的触发器；NueButton 根即 <button>）
const getRailButton = (): HTMLButtonElement | null => {
    const root = dropdownRef.value?.$el as HTMLElement | null | undefined
    return root?.querySelector<HTMLButtonElement>('.sync-rail-btn') ?? null
}

// @handlers 面板开启：渲染内容（C9）
const handleOpen = (): void => {
    panelOpen.value = true
}

// @handlers 面板关闭：移除内容 + 归还焦点给轨道按钮（C16：nextTick 同步可测；disabled 时跳过、事后不补）
const handleClose = (): void => {
    panelOpen.value = false
    void nextTick(() => {
        const button = getRailButton()
        if (!button || button.disabled) return
        button.focus()
    })
}

// @watch 设置对话框开启时收起面板（C11）：池内同级按 DOM 序叠放，面板 overlay 会压住后开的
//        对话框并吞点击；用响应式 open ref 而非非响应式 DOM 查询（快捷键抑制沿用它，两者不冲突）
watch(settingsDialogOpen, (visible) => {
    if (visible) dropdownRef.value?.close()
})

// @watch 偏好同步失败 ⇒ 可见提示（T136 GAP-2 / AC4-04：不静默吞；同一失败数不重复弹）
watch(
    () => status.value.preferenceFailedCount,
    (count, previous) => {
        if (count > 0 && count !== previous) {
            NueMessage.warn(t('sync.preferenceFailed', { count }))
        }
    }
)
</script>

<template>
    <!-- 宿主缺失即整体不渲染（C5/AC-08/AC-10）：元素目标 + v-if，无字符串选择器、无 warn -->
    <Teleport v-if="railBottomHost" :to="railBottomHost">
        <!--
          transparent（D5 = B，用户拍板）：overlay 不占屏 ⇒ ① 面板开着时点齿轮/轨道其它元素一次即生效；
          ② 库在 transparent 分支挂 ResizeObserver，消除 R13 面板纵向漂移；③ C11 的 ≤240ms 残留吞点击窗口消失。
        -->
        <nue-dropdown
            ref="dropdownRef"
            theme="sync-panel"
            trigger-type="click"
            placement="top-start"
            :transparent="true"
            @open="handleOpen"
            @close="handleClose"
        >
            <!--
              轨道按钮：可访问名走 aria-label（C13），异常态由既有键拼接（通道④）；展开态走 trigger slot 的 visible。
              T522：抽屉变体（吸底工具带）额外渲染可见短文字（图标形态随状态），rail 变体不渲染文字。
              R5：去掉外层 tooltip（用户裁定，rail 一并失去悬浮提示），可访问名仍由 aria-label 承载。
            -->
            <template #trigger="{ trigger, visible }">
                <nue-button
                    class="sync-rail-btn"
                    :class="[
                        statusTheme,
                        dataBadgeClass,
                        isDrawerHost ? 'sync-rail-btn--drawer' : ''
                    ]"
                    :theme="{ pure: true, icon: !isDrawerHost }"
                    :icon="isDrawerHost ? drawerIcon : 'ntd-sync2'"
                    :loading="syncing"
                    :aria-label="isDrawerHost ? drawerAriaLabel : statusText"
                    :aria-expanded="visible"
                    @click="trigger"
                >
                    <template v-if="isDrawerHost">{{ drawerStatusText }}</template>
                </nue-button>
            </template>
            <!--
              面板内容行：@open 渲染 / @close 移除（C9）；面板根是库内 <ul>，故每行均为 <li>（P8/C12）。
              以下 ②③④⑤ 由内容区顶部条迁入（T115b/r7：顶部零挂载，原文案逐字保留）。
            -->
            <!--
              面板分区行：@open 渲染 / @close 移除（C9）。面板根是库内 <ul> ⇒ **每个分区为一个 <li>**
              （P8/C12：直系子节点仍为 <li>），分区内部用 <div> 组织，按类别聚合（DESIGN §5.4）：
              主信息（时间 + 「立即同步」动作）/ 数据（可信度与覆盖度）/ 待处理（计数胶囊）/ 冲突 / 错误；
              分区之间只用留白分隔（无 1px 分隔线），正常态不铺空分区。
            -->
            <!-- 主信息（§4.8）：上次同步时间（正文色）+「立即同步」右对齐；正常态只多一句「数据已是最新」 -->
            <li class="sync-panel__section">
                <div class="sync-panel__main">
                    <span class="sync-panel__time">{{ lastSyncText }}</span>
                    <nue-button
                        class="sync-panel__action"
                        theme="pure,small"
                        icon="ntd-sync2"
                        :loading="manualSyncing"
                        @click="runManualSync"
                    >
                        {{ status.paused ? t('sync.retryNow') : t('sync.syncNow') }}
                    </nue-button>
                </div>
                <p v-if="allGood" class="sync-panel__hint">{{ t('sync.upToDate') }}</p>
            </li>
            <!-- 数据：② 回退本地镜像 / ③ 尚未同步完成 / ④ 未扫完 / ⑤ 触顶（仅相关时渲染） -->
            <li v-if="hasDataSection" class="sync-panel__section">
                <span class="sync-panel__section-title">{{ t('sync.section.data') }}</span>
                <div class="sync-panel__section-body">
                    <template v-if="freshness === 'mirror'">
                        <nue-text size="xs" color="var(--nue-warning-color-90)">
                            {{ t('offline.freshness.mirror', { time: timeText ?? '' }) }}
                        </nue-text>
                        <nue-text size="xs" color="var(--nue-secondary-text-color)">
                            {{ t('offline.freshness.mirrorHint') }}
                        </nue-text>
                    </template>
                    <template v-else-if="freshness === 'incomplete'">
                        <nue-text size="xs" color="var(--nue-warning-color-90)">
                            {{ t('offline.freshness.incomplete') }}
                        </nue-text>
                        <nue-text size="xs" color="var(--nue-secondary-text-color)">
                            {{ t('offline.freshness.incompleteHint') }}
                        </nue-text>
                    </template>
                    <!--
                      ④ 覆盖度：未扫完（瞬态；DEF-138 收窄触发 —— 只有镜像**触顶**（确知还有更多未拉）
                      时才随 ⑤ 出现）。普通同步不再凭空多出「数据」分区 ⇒ 分区数/高度不随运行增删
                      （文案与时序语义不变，AC13b 组合用例仍绿）。
                    -->
                    <nue-text
                        v-if="coverage.loadingMore && coverage.truncated"
                        size="xs"
                        color="var(--nue-secondary-text-color)"
                    >
                        {{ t('offline.coverage.loadingMore') }}
                    </nue-text>
                    <!-- ⑤ 覆盖度：触顶（常驻；N 取实际行数，取不到退通用文案，不编造数字） -->
                    <nue-text
                        v-if="coverage.truncated"
                        size="xs"
                        color="var(--nue-warning-color-90)"
                    >
                        {{
                            loadedCount > 0
                                ? t('offline.coverage.truncated', { count: loadedCount })
                                : t('offline.coverage.truncatedGeneric')
                        }}
                    </nue-text>
                </div>
            </li>
            <!-- 待处理：暂停 / 待推送 / 失败 / 偏好失败（横向 chips；仅 >0 时渲染） -->
            <li v-if="hasQueueSection" class="sync-panel__section">
                <span class="sync-panel__section-title">{{ t('sync.section.queue') }}</span>
                <div class="sync-panel__section-body sync-panel__chips">
                    <span v-if="status.paused" class="sync-panel__chip is-warning">
                        {{ t('sync.pendingOffline', { count: status.pendingCount }) }}
                    </span>
                    <span v-else-if="status.pendingCount > 0" class="sync-panel__chip is-warning">
                        {{ t('sync.pending', { count: status.pendingCount }) }}
                    </span>
                    <span v-if="status.failedCount > 0" class="sync-panel__chip is-error">
                        {{ t('sync.failed', { count: status.failedCount }) }}
                    </span>
                    <span v-if="status.preferenceFailedCount > 0" class="sync-panel__chip is-error">
                        {{ t('sync.preferenceFailed', { count: status.preferenceFailedCount }) }}
                    </span>
                </div>
            </li>
            <!-- 冲突：记账条数入口（可交互 ⇒ 冲突对话框）+ 达上限折叠提示 -->
            <li
                v-if="status.conflictCount > 0"
                ref="conflictEntryRowRef"
                class="sync-panel__section"
            >
                <span class="sync-panel__section-title">{{ t('sync.section.conflict') }}</span>
                <div class="sync-panel__section-body sync-panel__section-body--stack">
                    <button
                        class="sync-panel__row sync-conflict-entry"
                        type="button"
                        aria-haspopup="dialog"
                        @click="conflictDialogOpen = true"
                    >
                        <span class="sync-panel__row-text">
                            {{ t('sync.conflict', { count: status.conflictCount }) }}
                        </span>
                        <span class="sync-panel__row-chevron" aria-hidden="true">›</span>
                    </button>
                    <nue-text
                        v-if="status.conflictCount >= conflictJournalLimit"
                        size="xs"
                        color="var(--nue-warning-color-90)"
                    >
                        {{ t('sync.conflict.foldLimit') }}
                    </nue-text>
                </div>
            </li>
            <!--
              错误：最近一次运行的首个错误（2 行截断 + title 全文；禁 v-html）。
              DEF-138：运行开始时数据层会清空 `lastError`（ADR D-2 语义不动）⇒ 展示层保留上一轮摘要并
              标注来源，使**同步中分区不消失**；运行结束且成功 ⇒ 缓存清空、分区才移除。
            -->
            <li v-if="displayError" class="sync-panel__section">
                <span class="sync-panel__section-title">
                    {{ t('sync.section.error') }}
                    <span v-if="errorCarriedOver" class="sync-panel__section-note">
                        · {{ t('sync.errorFromLastRun') }}
                    </span>
                </span>
                <div class="sync-panel__section-body">
                    <nue-text
                        size="xs"
                        color="var(--nue-error-color-90)"
                        :clamped="2"
                        :title="displayError"
                    >
                        {{ displayError }}
                    </nue-text>
                </div>
            </li>
            <!-- 诊断：部分字段云端暂不承载（T471 信息级；说人话、不露内部键名；非可处置项 ⇒ 不作主徽标） -->
            <li v-if="status.droppedFieldCount > 0" class="sync-panel__section">
                <span class="sync-panel__section-title">{{ t('sync.section.diagnostic') }}</span>
                <div class="sync-panel__section-body">
                    <nue-text size="xs" color="var(--nue-secondary-text-color)">
                        {{ t('sync.droppedFields', { count: status.droppedFieldCount }) }}
                    </nue-text>
                </div>
            </li>
        </nue-dropdown>
        <!-- T338：冲突对话框（入口 = 面板行「冲突 N」；NueDialog 传送至 body 弹层池） -->
        <!-- T347：底部「关闭」/ × → close；Esc → before-close；三条路径均归还焦点到入口按钮 -->
        <ConflictDialog
            v-model="conflictDialogOpen"
            @close="closeConflictDialog"
            @before-close="focusConflictEntry"
        />
        <!--
          常驻读屏活动区域（NFR「只播摘要」）：只播同步中/失败计数/数据不完整摘要，**不含** lastError 全文。
          视觉隐藏用 WCAG 惯例（clip-path 而非 display:none/hidden，读屏仍可播报）；
          position:absolute 使其脱离 .aside__bottom 的 flex 流向，不产生 gap、不影响齿轮 rect。
        -->
        <div class="sync-live-region" aria-live="polite">{{ liveSummary }}</div>
    </Teleport>
</template>

<style scoped>
/* 轨道按钮：与齿轮同尺寸同色（C14/AC-11；常态 600 → hover 900），状态色另见 is-pending/is-failed */
.sync-rail-btn {
    --nue-button-color: var(--nue-primary-color-600);
    --nue-button-hover-color: var(--nue-primary-color-900);
    --nue-button-active-color: var(--nue-primary-color-900);
    --nue-button-border-color: transparent;
    /* 齿轮按钮无边框（border:none）——库按钮 1px 透明边框会多出 2px 外尺寸，
       故清零边框保证与齿轮 rect 同尺寸（库内无 border-width 令牌可用） */
    border: 0;
    font-size: var(--nue-text-2xl);
    /* 通道③ 角标定位锚点（position 变更不产生 layout shift） */
    position: relative;
}

/* D2：修正状态色令牌（原 --warning-color 是局部分组令牌、--nue-danger-hsl-color 全仓无定义） */
.sync-rail-btn.is-pending {
    --nue-button-color: var(--nue-warning-color-60);
}

.sync-rail-btn.is-failed {
    --nue-button-color: var(--nue-error-color-60);
}

/* T522 抽屉变体：一行工具带内的状态触发器（图标 + 短文字）；rail 无文字节点（桌面零变化） */
.sync-rail-btn--drawer {
    gap: var(--nue-gap-xs);
}

/* 可见短文字：12px（DESIGN §1.4）；颜色随状态（文本用 90 档 ⇒ 对比度 ≥4.5:1）；单行末尾省略 */
.sync-rail-btn--drawer :deep(.nue-button__text) {
    min-width: 0;
    font-size: var(--nue-text-xs);
    color: var(--nue-secondary-text-color);
}

.sync-rail-btn--drawer.is-pending :deep(.nue-button__text) {
    color: var(--nue-warning-color-90);
}

.sync-rail-btn--drawer.is-failed :deep(.nue-button__text) {
    color: var(--nue-error-color-90);
}

/* 通道③ 数据可信度角标（ADR D-4）：伪元素 ⇒ 不新增节点、不破 24×24 盒；置于盒内规避侧栏裁切 */
.sync-rail-btn::after {
    content: '';
    position: absolute;
    top: 1px;
    right: 1px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    display: none;
}

.sync-rail-btn.is-data-alert::after {
    display: block;
    background-color: var(--nue-error-color-60);
}

.sync-rail-btn.is-data-warn::after {
    display: block;
    background-color: var(--nue-warning-color-60);
}

/* 抽屉变体：数据可信度角标贴到**图标**右上角（rail 仍贴触发器右上角，逐字不变）；
   图标盒边长 = 触发器字号（--nue-text-2xl）⇒ 位置随图标自身尺寸，不写死像素 */
.sync-rail-btn--drawer::after {
    right: auto;
    left: calc(var(--nue-text-2xl) - 0.375rem);
    top: calc((var(--nue-box-size-md) - var(--nue-text-2xl)) / 2 - 0.125rem);
}

/* 面板分区（每个分区一个 <li>，由本组件渲染 ⇒ scoped 生效）：§4.8 只用**留白**分隔（不画分隔线） */
.sync-panel__section {
    display: flex;
    flex-direction: column;
    gap: var(--nue-gap-2xs);
}

/* 分区之间 ≥ --nue-gap-sm 的留白（首区不额外留白） */
.sync-panel__section + .sync-panel__section {
    margin-top: var(--nue-gap-sm);
}

.sync-panel__section-title {
    color: var(--nue-secondary-text-color);
    font-size: var(--nue-text-xs);
    font-weight: 500;
}

.sync-panel__section-body {
    display: flex;
    align-items: center;
    gap: var(--nue-gap-2xs);
    font-size: var(--nue-text-xs);
}

/* 纵向分区内容（冲突：可点行 + 折叠提示占满宽度、上下排列） */
.sync-panel__section-body--stack {
    flex-direction: column;
    align-items: stretch;
}

/* 主信息行（§4.8）：时间用正文色（不是次要色小字），动作右对齐 */
.sync-panel__main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--nue-gap-xs);
}

.sync-panel__time {
    font-size: var(--nue-text-sm);
    font-weight: 500;
    color: var(--nue-primary-text-color);
}

/* DEF-138 ③：动作按钮定宽占位 —— loading 时图标换形态、文案宽度不变 ⇒ 右缘不跳
   （6rem ≈ 图标 1em + 间距 + 4 个汉字标签在 --nue-text-xs 下的实测宽度，留 1 字余量） */
.sync-panel__action {
    flex: none;
    min-width: 6rem;
    justify-content: center;
}

/* 正常态一句话（§4.8）：次要色小字，不抢主信息 */
/* 分区标题里的来源标注（DEF-138：同步中沿用上次结果） */
.sync-panel__section-note {
    color: var(--nue-secondary-text-color);
    font-weight: 400;
}

.sync-panel__hint {
    margin: 0;
    font-size: var(--nue-text-xs);
    color: var(--nue-secondary-text-color);
}

/* 计数 chips：横向排列（不占整行、不竖堆） */
.sync-panel__chips {
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--nue-gap-xs);
}

/* 计数胶囊（§4.8）：淡底 + 语义文字色 + 1px 语义边框（文本 ≥4.5:1、边框 ≥3:1） */
.sync-panel__chip {
    display: inline-flex;
    align-items: center;
    padding: 2px var(--nue-gap-xs);
    border: 1px solid var(--nue-border-color);
    border-radius: var(--nue-primary-radius);
    background-color: var(--nue-primary-color-100);
    color: var(--nue-primary-text-color);
    font-size: var(--nue-text-2xs);
}

.sync-panel__chip.is-warning {
    border-color: var(--nue-warning-color-60);
    background-color: var(--nue-warning-color-10);
    color: var(--nue-warning-color-90);
}

.sync-panel__chip.is-error {
    border-color: var(--nue-error-color-60);
    background-color: var(--nue-error-color-10);
    color: var(--nue-error-color-90);
}

/* 可点行（§4.8：冲突入口）：整行可点、点击区 ≥40px；hover **只**用背景弱变化（不加边框/阴影） */
.sync-panel__row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--nue-gap-xs);
    width: 100%;
    min-height: var(--nue-box-size-md);
    padding: 0 var(--nue-padding-2xs);
    border: 0;
    border-radius: var(--nue-primary-radius);
    background-color: transparent;
    color: var(--nue-primary-text-color);
    font: inherit;
    font-size: var(--nue-text-xs);
    text-align: left;
    cursor: pointer;
    transition: background-color var(--nue-animation-duration-short)
        var(--nue-animation-timing-function);
}

/* hover 弱底：§4.8 定的 `--nue-primary-color-50` 当前主题（nue-ui-theme-shadlike）未定义
   ⇒ 回退到既有 `--nue-primary-color-100`（色阶定义后自动改用 -50，无需再改本行） */
.sync-panel__row:hover {
    background-color: var(--nue-primary-color-50, var(--nue-primary-color-100));
}

.sync-panel__row:focus-visible {
    outline: 2px solid var(--nue-primary-color-500);
    outline-offset: 1px;
}

.sync-panel__row-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* 可点行的方向提示（符号通道；纯装饰，读屏跳过） */
.sync-panel__row-chevron {
    flex: none;
    color: var(--nue-secondary-text-color);
}

/* 动效降级（可访问性基线） */
@media (prefers-reduced-motion: reduce) {
    .sync-panel__row {
        transition: none;
    }
}

/* 读屏活动区域：视觉隐藏（WCAG sr-only，非 display:none/hidden）；绝对定位脱离 flex 布局 */
.sync-live-region {
    position: absolute;
    top: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}
</style>

<style>
/* 面板根 <ul> 由库渲染并经弹层池 Teleport（无本组件 scope id）→ 用 theme 类限定作用域。
   限宽避免超长 lastError 撑破面板（AC-05；行内文本为 2 行截断）。 */
.nue-dropdown--sync-panel {
    min-width: 12rem;
    max-width: 24rem;
    /* §4.8 长内容：整体限高 + 内滚，不撑破视口（窄屏同样适用，不影响宽度契约） */
    max-height: 60vh;
    overflow-y: auto;
    padding: var(--nue-padding-xs);
}

/* T521：抽屉变体（≤445px）里同步入口位于 256px 抽屉中部，面板按 top-start 锚定后
   经库内自动翻转仍可能超出屏宽 ⇒ 限宽 15rem（2×（触发器中心 − 边距）），
   320px 档不横向溢出（AC3）；桌面 rail（>445px）保持 24rem 不变（AC4）。 */
@media screen and (max-width: 445px) {
    .nue-dropdown--sync-panel {
        max-width: 15rem;
    }
}
</style>