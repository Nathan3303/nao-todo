<script lang="ts" setup>
import { computed, inject, nextTick, onMounted, provide, ref, watch } from 'vue'
import { INDEX_VIEW_CONTEXT_KEY } from '@/views/index/context'
import {
    TaskDetailsAdapter,
    TaskPrioritySelectOptions,
    TaskStateSelectOptions,
    TaskTagBar
} from '@nao-todo/presentation/task'
import { LoadingError } from '@nao-todo/shared/components/loading-error'
import { assetUrl } from '@nao-todo/shared/utils/asset-url'
import { t } from '@nao-todo/shared/locales'
import { TaskBasicInfo } from '@nao-todo/shared/components/task-basic-info'
import { TaskDateInfo } from '@nao-todo/shared/components/task-date-info'
import { TaskArchivedBadge } from '@nao-todo/shared/components/task-archived-badge'
import { NueMessage, NuePrompt } from 'nue-ui'
import { type SearchRow } from '@/components/search/search-tasks'
import type { TaskTagViewObject } from '@nao-todo/domain-task'
import useSearchEngine from '@/components/search/use-search'
import SearchFilterBar from '@/components/search/search-filter-bar.vue'
import { SearchAside } from '@/components/search/aside'
import {
    deriveSavedSearchName,
    SAVED_SEARCH_MAX,
    type SavedSearch,
    type SavedSearchNameContext
} from '@/components/search/saved-search'
import { SEARCH_VIEW_CONTEXT_KEY } from './context'
import { useTagsStore } from '@nao-todo/presentation/tag'
import { useSearchView } from './search-view'

defineOptions({ name: 'SearchView' })

// —— 数据管线 + 视图初始化（DI 组装在组合式内；视图零业务逻辑） ——
const {
    keyword,
    writeKeyword,
    clearKeyword,
    ready,
    firstLoading,
    error,
    retry,
    capped,
    enumerating,
    enumFailures,
    enumRatePaused,
    enumBudgetPaused,
    rows,
    resultCount,
    hasMore,
    allLoaded,
    showMore,
    filterProjectIds,
    filterTagIds,
    filterPriorities,
    filterStates,
    includeArchived,
    filtersActive,
    sort,
    dueFrom,
    dueTo,
    includeNoDue,
    selectSortField,
    selectSortOrder,
    setDueFrom,
    setDueTo,
    clearDueRange,
    toggleProjectFilter,
    toggleTagFilter,
    togglePriorityFilter,
    toggleStateFilter,
    clearFilters,
    queryState,
    applyQuery
} = useSearchEngine()
const {
    init,
    isLoading: viewLoading,
    error: viewError,
    isDisplayAside,
    switchDisplayAside,
    savedSearch,
    searchHistory
} = useSearchView()

// @context UI 级方法/取色（业务依赖已由引擎/视图本地组装）
const { showTaskDetails, getProjectName } = inject(INDEX_VIEW_CONTEXT_KEY)!
const tagsStore = useTagsStore()

// @composable 搜索页共享状态（单一真源：由 useSearchView 实例化，侧栏注入同一实例）
const {
    history,
    record: recordSearchHistory,
    remove: removeSearchHistory,
    clear: clearSearchHistory
} = searchHistory
const {
    savedSearches,
    add: addSavedSearchItem,
    remove: removeSavedSearchItem,
    rename: renameSavedSearchItem,
    reorder: reorderSavedSearches
} = savedSearch

const searchBoxRef = ref<HTMLElement | null>(null)

// 长列表 DOM 策略（T884 AC9，阈值 ≤1000）：>500 行启用 content-visibility + 分批挂载预算（每批 500 行）
const LONG_LIST_THRESHOLD = 500
const LONG_LIST_MOUNT_BATCH = 500
const scrollRef = ref<HTMLElement | null>(null)
const mountedLimit = ref(LONG_LIST_THRESHOLD)
// @computed 长列表标记（仅超阈值时给结果容器挂策略类）
const isLongList = computed(() => rows.value.length > LONG_LIST_THRESHOLD)
// @computed 当前实际挂载到 DOM 的行（≤阈值全挂；>阈值按预算分批挂载，滚动触底继续挂）
const mountedRows = computed(() =>
    isLongList.value
        ? rows.value.slice(0, Math.min(rows.value.length, mountedLimit.value))
        : rows.value
)
// @method 滚动触底追加挂载预算（继续显示已加载行，不改变引擎已加载计数 M）
const onResultsScroll = () => {
    if (!isLongList.value) return
    const el = scrollRef.value
    if (!el) return
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 200) return
    if (mountedLimit.value >= rows.value.length) return
    mountedLimit.value += LONG_LIST_MOUNT_BATCH
}
// 条件变化 ⇒ 挂载预算回到首批（与引擎「回第一页」同节奏）
watch(
    [
        keyword,
        filterProjectIds,
        filterTagIds,
        filterPriorities,
        filterStates,
        includeArchived,
        sort,
        dueFrom,
        dueTo,
        includeNoDue
    ],
    () => {
        mountedLimit.value = LONG_LIST_THRESHOLD
    },
    { deep: true }
)

// @computed 门禁：首拉（无缓存）+ 项目/标签初始化
const gateLoading = computed(() => viewLoading.value || firstLoading.value)
const gateError = computed(() => {
    if (ready.value) return false // 有缓存：错误降级为页内轻提示，保留旧结果不闪屏
    return viewError.value !== '' || error.value !== ''
})

// @method 输入（NueInput update:model-value → 去抖/结果重算在引擎内；清空由 clearable 内置按钮触发同路径）
const onClear = () => {
    clearKeyword()
    focusSearchBox()
}

// @method 搜索框聚焦（NueInput 内部 input）
const focusSearchBox = () => {
    const inner = searchBoxRef.value?.querySelector<HTMLInputElement>('input')
    inner?.focus()
}

// @method 重试（整页门禁或后台刷新的统一出口）
const handleRetry = () => {
    if (viewError.value !== '') {
        viewError.value = ''
        void init()
    }
    if (error.value !== '') retry()
}

// @method 视图初始化失败重试（清单/标签加载）
const retryViewInit = () => {
    viewError.value = ''
    void init()
}

// @computed 已应用筛选项总数（无结果态双清入口文案用）
const filterTotalCount = computed(
    () =>
        filterProjectIds.value.length +
        filterTagIds.value.length +
        filterPriorities.value.length +
        filterStates.value.length
)

// @method 一键清空筛选（关键词保留）
const onClearFilters = () => clearFilters()

// @method 行点击 → 打开内嵌详情（D3：有效回找即记录历史；返回后关键词/结果保持）
const openTaskDetails = (row: SearchRow) => {
    recordSearchHistory(keyword.value)
    showTaskDetails(row.task.id)
}

// @method 应用关键词（侧栏最近搜索复现；回焦由侧栏负责）
const applyKeyword = (value: string) => {
    writeKeyword(value)
}

// @computed 保存可用性（任一条件非空：关键词或筛选）
const canSaveSearch = computed(() => filtersActive.value || keyword.value.trim() !== '')

// @method 自动命名上下文（清单/标签/优先级/状态文案解析）
const savedSearchNameContext = (): SavedSearchNameContext => ({
    projectNameOf: (id) => (id === '' ? t('component.taskSelector.inbox') : getProjectName(id)),
    tagNameOf: (id) => tagsStore.getTag(id)?.name,
    priorityLabelOf: (value) =>
        TaskPrioritySelectOptions.value.find((option) => option.value === value)?.label,
    stateLabelOf: (value) =>
        TaskStateSelectOptions.value.find((option) => option.value === value)?.label,
    fallback: t('search.saved.defaultName')
})

// @method 命名输入（默认自动名可改；空名校验拦截）
const promptSavedSearchName = async (title: string, initial: string): Promise<string | null> => {
    const [isByCancel, value] = await NuePrompt({
        title,
        inputValue: initial,
        placeholder: t('search.saved.namePlaceholder'),
        confirmButtonText: t('common.save'),
        cancelButtonText: t('common.cancel'),
        validator: (input) =>
            typeof input === 'string' && input.trim() !== '' ? null : t('search.saved.nameRequired')
    })
    if (isByCancel) return null
    return String(value ?? '').trim()
}

// @method 保存当前完整条件为常用搜索
const onSaveSearch = async () => {
    if (!canSaveSearch.value) return
    const name = await promptSavedSearchName(
        t('search.saved.saveTitle'),
        deriveSavedSearchName(queryState.value, savedSearchNameContext())
    )
    if (name === null) return
    const result = addSavedSearchItem(name, queryState.value)
    if (result === 'full') {
        NueMessage.warn(t('search.saved.limitReached', { max: SAVED_SEARCH_MAX }))
    } else if (result === 'ok') {
        NueMessage.success(t('search.saved.saved'))
    }
}

// @method 复现常用搜索（完整条件应用 + URL 同步由引擎 watch 负责；回焦由侧栏负责）
const applySavedSearch = (item: SavedSearch) => {
    applyQuery(item.query)
}

// @provide 搜索视图上下文（侧栏与主区共享同一份状态 + 跨区回调）
provide(SEARCH_VIEW_CONTEXT_KEY, {
    savedSearches,
    removeSavedSearch: removeSavedSearchItem,
    renameSavedSearch: renameSavedSearchItem,
    reorderSavedSearches,
    history,
    removeHistory: removeSearchHistory,
    clearHistory: clearSearchHistory,
    applyKeyword,
    applySavedSearch,
    focusSearchBox
})

// @method 行键盘可达：Enter 开详情 / Esc 回搜索框（SEA-02 SR-3）
const handleRowKeydown = (row: SearchRow, event: KeyboardEvent) => {
    if (event.key === 'Enter') {
        event.preventDefault()
        openTaskDetails(row)
    } else if (event.key === 'Escape') {
        event.preventDefault()
        focusSearchBox()
    }
}

// @computed 可用标签（TaskTagBar 所需 props；标签色为用户数据，展示层唯一颜色豁免）
const availableTagOptions = computed<TaskTagViewObject[]>(() =>
    [...tagsStore.tags.values()].map((tag) => ({
        id: tag.id,
        name: tag.name,
        color: tag.color
    }))
)
const isDone = (task: SearchRow['task']) => task.state === 'done'
// 日期展示源：沿用 endAt ?? startAt（原始 ISO 交给 TaskDateInfo 相对文案 + 时刻级过期着色）
const dateIsoOf = (task: SearchRow['task']) => task.endAt || task.startAt || ''
// 优先级圆点色（urgent=error 深红 / high=error 红 / medium=warning 琥珀 / low 无；完成态不显示）
const priorityDotOf = (task: SearchRow['task']) => {
    if (isDone(task)) return ''
    if (task.priority === 'urgent') return 'var(--nue-error-color-70)'
    if (task.priority === 'high') return 'var(--nue-error-color-60)'
    if (task.priority === 'medium') return 'var(--nue-warning-color-60)'
    return ''
}
// 优先级可读文案（title，非仅颜色）
const priorityTitleOf = (task: SearchRow['task']) => {
    if (task.priority === 'urgent') return t('task.priority.urgent')
    if (task.priority === 'high') return t('task.priority.high')
    if (task.priority === 'medium') return t('task.priority.medium')
    return ''
}

// @lifecycle 视图初始化 + 输入自动聚焦（门禁通过后聚焦）
onMounted(() => {
    void init()
    nextTick(focusSearchBox)
})
watch(
    () => gateLoading.value,
    (loading) => {
        if (!loading) nextTick(focusSearchBox)
    }
)
</script>

<template>
    <nue-container>
        <loading-error :loading="gateLoading" :error="gateError">
            <!-- 错误态（重试） -->
            <template #error>
                <nue-div vertical align="center" gap="12px">
                    <nue-text>{{ viewError || error }}</nue-text>
                    <nue-button theme="primary,small" @click="handleRetry">
                        {{ t('common.retry') }}
                    </nue-button>
                </nue-div>
            </template>
            <!-- 内容区域 -->
            <nue-main>
                <search-aside />
                <nue-content fill class="search-page">
                    <nue-div vertical class="search-toolbar" gap="var(--nue-gap-sm)">
                        <div ref="searchBoxRef" class="search-input-row">
                            <nue-button
                                :icon="isDisplayAside ? 'menu-close' : 'menu-open'"
                                theme="icon,ghost"
                                :title="
                                    isDisplayAside
                                        ? t('common.collapseAside')
                                        : t('common.expandAside')
                                "
                                :aria-label="
                                    isDisplayAside
                                        ? t('common.collapseAside')
                                        : t('common.expandAside')
                                "
                                @click="switchDisplayAside"
                            />
                            <nue-input
                                :model-value="keyword"
                                icon="search"
                                clearable
                                :placeholder="t('search.placeholder')"
                                @update:model-value="writeKeyword"
                            />
                        </div>
                        <!-- 结构化筛选栏（SEA-03：四维多选 + 一键清空） -->
                        <search-filter-bar
                            :selected-project-ids="filterProjectIds"
                            :selected-tag-ids="filterTagIds"
                            :selected-priorities="filterPriorities"
                            :selected-states="filterStates"
                            :active="filtersActive"
                            :include-archived="includeArchived"
                            :can-save="canSaveSearch"
                            :sort="sort"
                            :due-from="dueFrom"
                            :due-to="dueTo"
                            :include-no-due="includeNoDue"
                            @toggle-project="toggleProjectFilter"
                            @toggle-tag="toggleTagFilter"
                            @toggle-priority="togglePriorityFilter"
                            @toggle-state="toggleStateFilter"
                            @toggle-archived="includeArchived = $event"
                            @select-sort-field="selectSortField"
                            @select-sort-order="selectSortOrder"
                            @update:due-from="setDueFrom"
                            @update:due-to="setDueTo"
                            @update:include-no-due="includeNoDue = $event"
                            @clear-due="clearDueRange"
                            @clear="onClearFilters"
                            @save="onSaveSearch"
                        />
                        <!-- 结果 N + 子任务补拉/失败/超限/后台刷新轻提示 -->
                        <nue-div
                            class="search-toolbar__meta"
                            align="center"
                            gap="var(--nue-gap-sm)"
                        >
                            <nue-text
                                v-if="keyword && ready"
                                size="var(--nue-text-sm)"
                                class="srch-count"
                                aria-live="polite"
                            >
                                {{
                                    resultCount === 0
                                        ? t('search.totalCount', { total: 0 })
                                        : t('search.loadedCount', {
                                              loaded: rows.length,
                                              total: resultCount
                                          })
                                }}
                            </nue-text>
                            <nue-text
                                v-if="enumerating || enumRatePaused"
                                size="var(--nue-text-sm)"
                                class="srch-tip"
                                :class="{ 'srch-tip--warn': enumRatePaused }"
                            >
                                {{
                                    enumRatePaused
                                        ? t('search.enumRatePaused')
                                        : t('search.enumerating')
                                }}
                            </nue-text>
                            <nue-text
                                v-if="enumFailures > 0"
                                size="var(--nue-text-sm)"
                                class="srch-tip srch-tip--warn"
                            >
                                {{ t('search.enumFailures', { count: enumFailures }) }}
                            </nue-text>
                            <!-- T770：补拉超单轮时间预算（结果较多）⇒ 暂停提示，改关键词后继续 -->
                            <nue-text
                                v-if="enumBudgetPaused && !enumerating"
                                size="var(--nue-text-sm)"
                                class="srch-tip"
                            >
                                {{ t('search.enumBudgetPaused') }}
                            </nue-text>
                            <nue-text
                                v-if="capped"
                                size="var(--nue-text-sm)"
                                class="srch-tip srch-tip--warn"
                            >
                                {{ t('search.capped') }}
                            </nue-text>
                            <nue-text
                                v-if="error && ready"
                                size="var(--nue-text-sm)"
                                class="srch-tip srch-tip--warn"
                            >
                                {{ t('search.refreshFailed') }}
                                <nue-button theme="small,ghost" @click="retry">
                                    {{ t('common.retry') }}
                                </nue-button>
                            </nue-text>
                            <nue-text
                                v-if="viewError && ready"
                                size="var(--nue-text-sm)"
                                class="srch-tip srch-tip--warn"
                            >
                                {{ t('search.viewLoadFailed') }}
                                <nue-button theme="small,ghost" @click="retryViewInit">
                                    {{ t('common.retry') }}
                                </nue-button>
                            </nue-text>
                        </nue-div>
                    </nue-div>

                    <!-- 结果独立滚动区（工具栏吸顶：输入/提示固定；空/错状态 = LoadingError 范式） -->
                    <div ref="scrollRef" class="search-scroll" @scroll="onResultsScroll">
                        <!-- 空词引导态（无关键词且无错误；图片口径与任务子视图一致）+ 最近搜索 -->
                        <nue-div
                            v-if="ready && !error && !keyword"
                            vertical
                            class="search-empty"
                            gap="var(--nue-gap-sm)"
                        >
                            <nue-empty
                                :image-src="assetUrl('/images/notaskhere.webp')"
                                image-size="6rem"
                                class="search-state"
                            >
                                <nue-text size="var(--nue-text-sm)">{{
                                    t('search.emptyHint')
                                }}</nue-text>
                            </nue-empty>
                        </nue-div>
                        <loading-error
                            v-else
                            :loading="false"
                            :error="!ready && !!error"
                            error-image-size="6rem"
                            :error-image-src="assetUrl('/images/error.webp')"
                            :empty="ready && resultCount === 0"
                            empty-image-size="6rem"
                            :empty-image-src="assetUrl('/images/notaskhere.webp')"
                        >
                            <template #error>
                                <nue-div vertical align="center" gap="10px">
                                    <nue-text size="var(--nue-text-sm)">
                                        {{ t('search.searchFailed') }}
                                    </nue-text>
                                    <nue-button theme="primary,small" @click="retry">
                                        {{ t('common.retry') }}
                                    </nue-button>
                                </nue-div>
                            </template>
                            <template #empty>
                                <nue-div vertical align="center" gap="10px">
                                    <nue-text size="var(--nue-text-sm)">
                                        {{ t('search.noResult', { keyword }) }}
                                    </nue-text>
                                    <nue-text
                                        v-if="filterTotalCount > 0"
                                        size="var(--nue-text-xs)"
                                        class="srch-tip"
                                    >
                                        {{
                                            t('search.filtersApplied', { count: filterTotalCount })
                                        }}
                                    </nue-text>
                                    <nue-div align="center" gap="10px">
                                        <nue-button
                                            v-if="filterTotalCount > 0"
                                            theme="small,ghost"
                                            @click="onClearFilters"
                                        >
                                            {{ t('search.clearFilters') }}
                                        </nue-button>
                                        <nue-button theme="small,primary" @click="onClear">
                                            {{ t('search.clearKeyword') }}
                                        </nue-button>
                                    </nue-div>
                                </nue-div>
                            </template>

                            <!-- 结果列表（行点击开内嵌详情；loading-error 默认槽，空/错时自动隐藏） -->
                            <nue-div
                                vertical
                                class="search-results"
                                :class="{ 'search-results--long': isLongList }"
                            >
                                <nue-div
                                    v-for="row in mountedRows"
                                    :key="row.task.id"
                                    vertical
                                    role="button"
                                    tabindex="0"
                                    :aria-label="row.task.name"
                                    :title="row.task.name"
                                    class="search-row"
                                    :class="{ 'search-row--done': isDone(row.task) }"
                                    :data-archived="row.task.isArchived ? 'true' : 'false'"
                                    @click="openTaskDetails(row)"
                                    @keydown="handleRowKeydown(row, $event)"
                                >
                                    <nue-div class="search-row__name" align="center" gap="8px">
                                        <span
                                            v-if="priorityDotOf(row.task)"
                                            :title="priorityTitleOf(row.task)"
                                            class="search-row__dot"
                                            :style="{ background: priorityDotOf(row.task) }"
                                        />
                                        <span class="search-row__name-text">
                                            <template
                                                v-for="(seg, idx) in row.nameSegments"
                                                :key="idx"
                                            >
                                                <span v-if="seg.hit" class="srch-hl">{{
                                                    seg.text
                                                }}</span>
                                                <template v-else>{{ seg.text }}</template>
                                            </template>
                                        </span>
                                    </nue-div>
                                    <nue-div
                                        v-if="row.descriptionSegments"
                                        class="search-row__desc"
                                        align="center"
                                    >
                                        <span
                                            class="search-row__desc-text"
                                            :title="row.task.description"
                                        >
                                            <template
                                                v-for="(seg, idx) in row.descriptionSegments"
                                                :key="idx"
                                            >
                                                <span v-if="seg.hit" class="srch-hl">{{
                                                    seg.text
                                                }}</span>
                                                <template v-else>{{ seg.text }}</template>
                                            </template>
                                        </span>
                                    </nue-div>
                                    <nue-div class="search-row__meta" align="center">
                                        <!-- S7a：仅名称未命中、备注命中时显示命中来源 -->
                                        <nue-text
                                            v-if="row.descriptionOnlyHit"
                                            size="var(--nue-text-xs)"
                                            class="search-row__badge"
                                        >
                                            {{ t('search.hitInDescription') }}
                                        </nue-text>
                                        <!-- P2/T885：已纳入的归档状态标识（图标 + 文案 + 中性弱化色三重冗余） -->
                                        <task-archived-badge
                                            v-if="row.task.isArchived"
                                            :label="t('search.state.archived')"
                                            small
                                        />
                                        <task-basic-info
                                            v-if="row.task.projectId"
                                            no-icon
                                            :text="
                                                t('search.projectName', {
                                                    name: getProjectName(row.task.projectId)
                                                })
                                            "
                                        />
                                        <task-tag-bar
                                            v-if="row.task.tags.length"
                                            :available-tags="availableTagOptions"
                                            :task-tag-ids="row.task.tags"
                                            readonly
                                            small
                                        />
                                        <task-date-info
                                            v-if="dateIsoOf(row.task)"
                                            :date="dateIsoOf(row.task)"
                                            :colored="!isDone(row.task)"
                                        />
                                    </nue-div>
                                </nue-div>
                                <!-- T770/T884：按窗口展示（默认前 50 条）⇒「显示更多」+50，不设上限；
                                     >500 行时 DOM 按挂载预算分批渲染，滚动触底继续挂载 -->
                                <nue-div v-if="hasMore" class="search-more" align="center">
                                    <nue-button theme="small" @click="showMore">
                                        {{ t('search.showMore') }}
                                    </nue-button>
                                </nue-div>
                                <nue-text
                                    v-else-if="allLoaded"
                                    size="var(--nue-text-sm)"
                                    class="srch-tip search-more__all"
                                >
                                    {{ t('search.allLoaded') }}
                                </nue-text>
                            </nue-div>
                        </loading-error>
                    </div>
                </nue-content>
                <!-- 任务详情适配器（内嵌：路由 taskId 参数驱动，返回保持关键词/结果） -->
                <task-details-adapter />
            </nue-main>
        </loading-error>
    </nue-container>
</template>

<style scoped>
/* SEA-02：样式全部引用 nue-ui-theme-shadlike 令牌（明暗自动适配）；无新增 hex/rgb。
   基线对齐任务表格行（table.css）：名称 df2/primary-900、描述 sm/primary-500、
   属性列 sm/primary-800、行 hover=primary 底、done=整行 opacity .8。 */

.search-page {
    display: flex;
    flex-direction: column;
    gap: var(--nue-gap-xs);
    padding: var(--nue-padding-md) var(--nue-padding-lg);
    box-sizing: border-box;
    min-width: 0;
    height: 100%;
    overflow: hidden;
}

/* —— 工具栏（吸顶区：输入框与提示固定在结果滚动区之外） —— */
.search-toolbar {
    flex: none;
    width: 100%;
    max-width: 860px;
    margin: 0 auto;
    z-index: 1;
}

.search-input-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--nue-gap-xs);
}
.search-input-row > .nue-button {
    flex: none;
}
.search-input-row > .nue-input {
    flex: 1;
    min-width: 0;
}
.search-input-row :deep(input) {
    font-size: var(--nue-text-df2);
}

.search-toolbar__meta {
    min-height: 20px;
    padding: 0 2px;
    flex-wrap: wrap;
}

.srch-count {
    color: var(--nue-primary-text-color);
    font-size: var(--nue-text-sm);
}
.srch-tip {
    color: var(--nue-secondary-text-color);
}
.srch-tip--warn {
    color: var(--nue-warning-color-60);
}

/* —— 结果独立滚动区（空态/无结果/列表同区；输入/提示固定不丢失） —— */
.search-scroll {
    flex: 1;
    min-height: 0;
    width: 100%;
    max-width: 860px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: var(--nue-gap-2xs);
    overflow-y: auto;
    overflow-x: hidden;
}

/* —— 空态 / 无结果态 —— */
.search-state {
    flex: 1;
    width: 100%;
    min-height: 160px;
}

/* —— 空词态：引导 —— */
.search-empty {
    flex: 1;
    width: 100%;
    min-height: 160px;
    align-items: stretch;
}

/* —— 结果列表 —— */
.search-results {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--nue-gap-2xs);
    padding-bottom: var(--nue-padding-df);
}

.search-row {
    width: 100%;
    box-sizing: border-box;
    padding: var(--nue-padding-sm) var(--nue-padding-df);
    border-radius: var(--nue-primary-radius);
    cursor: pointer;
    outline: none;
    gap: 0;
    transition:
        background-color var(--nue-animation-duration-short) var(--nue-animation-timing-function),
        border-color var(--nue-animation-duration-short) var(--nue-animation-timing-function);
}
.search-row:hover {
    background: color-mix(in srgb, var(--nue-primary-text-color) 7%, var(--nue-primary-color-0));
}
.search-row:active {
    background: color-mix(in srgb, var(--nue-primary-text-color) 12%, var(--nue-primary-color-0));
}
/* 键盘可达：可见焦点环（令牌描边；勿 outline:none 无替代） */
.search-row:focus-visible {
    outline: 2px solid var(--nue-primary-color-500);
    outline-offset: 2px;
}

.search-row__name {
    width: 100%;
    min-width: 0;
    gap: var(--nue-gap-2xs);
}

/* 名称：df2 / primary-900；≤2 行省略 + 原生 title 全文；CJK 正常换行 + 长 token 可断 */
.search-row__name-text {
    flex: 1;
    min-width: 0;
    font-size: var(--nue-text-df2);
    line-height: 1.5;
    color: var(--nue-primary-color-900);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
}

.search-row__desc {
    width: 100%;
    min-width: 0;
    margin-top: var(--nue-gap-2xs);
}
/* 描述：sm / primary-500；同两行 clamp（命中片段预览） */
.search-row__desc-text {
    display: -webkit-box;
    -webkit-line-clamp: 3; /* 对齐任务列表行口径（list-main：clamp 3 + title 全文） */
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: var(--nue-text-sm);
    line-height: 1.5;
    color: var(--nue-primary-color-500);
}

.search-row__dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-top: calc((var(--nue-text-df2) * 1.5 - 8px) / 2);
}

/* 高亮（纯文本分段渲染，底色同源 ramp 令牌，明暗可辨；禁字面量颜色） */
.srch-hl {
    background: color-mix(in srgb, var(--nue-primary-color-500) 26%, var(--nue-primary-color-0));
    border-radius: var(--nue-radius-sm);
    padding: 0 1px;
}

/* —— meta（属性列口径：sm / primary-800） —— */
.search-row__meta {
    width: 100%;
    margin-top: var(--nue-gap-2xs);
    row-gap: var(--nue-gap-xs);
    column-gap: var(--nue-gap-sm); /* 清单/标签/日期分隔间距保持可辨 */
    flex-wrap: wrap;
    min-height: 20px;
    align-items: center;
}

/* —— 行内标识（S7 命中来源 / 已删除·已放弃；令牌色，双主题可辨） —— */
.search-row__badge {
    flex: none;
    padding: 0 var(--nue-padding-2xs);
    border-radius: var(--nue-radius-sm);
    color: var(--nue-secondary-text-color);
    background: color-mix(in srgb, var(--nue-primary-text-color) 8%, var(--nue-primary-color-0));
}

/* 完成态：整行 opacity .8 + 名称删划线 + 无优先级点；meta 保持可读 */
.search-row--done {
    opacity: 0.8;
}
.search-row--done .search-row__name-text {
    text-decoration: line-through;
    text-decoration-color: var(--nue-primary-color-600);
}
.search-row--done .search-row__dot {
    display: none;
}
/* T885：归档行去强调（灰阶；与列表 T795 同口径） */
.search-row[data-archived='true'] {
    filter: grayscale(1);
}

/* —— T770/T884 展示窗口底部（「显示更多」/「已全部加载」；居中、与列表同宽） —— */
.search-more {
    width: 100%;
    padding: var(--nue-padding-sm) 0;
    justify-content: center;
}
.search-more__all {
    width: 100%;
    text-align: center;
}

/* T884 AC9：长列表（>200 行）启用 content-visibility，跳过屏外行渲染；DOM 保留全部行，
   hover / 点击 / 键盘 focus 不失效（聚焦元素由浏览器强制渲染）。 */
.search-results--long .search-row {
    content-visibility: auto;
    contain-intrinsic-size: auto 4rem;
}
</style>