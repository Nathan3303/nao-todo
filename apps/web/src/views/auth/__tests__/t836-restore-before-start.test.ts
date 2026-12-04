// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createPinia, setActivePinia } from 'pinia'
import { USER_JWT_LOCALSTORAGE_KEY } from '@nao-todo/domain-identity'

/**
 * 421 P1 · 顺序硬约束：`restoreMirrorStatus()` **严格早于** `syncService.start()`
 *
 * @description 这两步分属**两个模块**：`views/auth/routes.ts`（守卫放行前：bootstrap + restore）与
 *              `data-plane.ts`（挂载后：start）。此前只有「restore 晚于 bootstrap」与「start 发生」
 *              两个各自的存在性断言，**跨模块先后无判序断言** ⇒ 顺序被悄悄改动时行为不报错、
 *              只会偶发「首帧闪「尚未同步完成」/ 离线镜像新鲜度用不到」。
 *              本用例驱动**真实**的两段代码（同一进程、同一 `syncService` 替身），用
 *              `invocationCallOrder` 断言三者的先后：bootstrap 清理 < restore < start。
 *
 * 变异易感（可杀性）：
 * - 把 restore 从守卫挪到 `startWebDataPlane()` 里 `start()` **之后** ⇒ restoreOrder > startOrder ⇒ 红；
 * - 删掉守卫里的 restore ⇒ `restoreOrder` 未定义 ⇒ 红。
 */

const mocks = vi.hoisted(() => ({
    resolveUserIdFromStoredJwt: vi.fn(),
    getCurrentUserId: vi.fn(),
    setCurrentUserId: vi.fn(),
    checkAndCleanExpired: vi.fn(async () => false),
    restoreMirrorStatus: vi.fn(async () => undefined),
    start: vi.fn(async () => ({ ok: true })),
    schedulePush: vi.fn(),
    setDirtyListener: vi.fn(),
    unregister: vi.fn(),
    registerBackfillTriggers: vi.fn(),
    selfHeal: vi.fn(async (): Promise<{ action: 'none' }> => ({ action: 'none' })),
    showRebuilt: vi.fn(),
    showBlocked: vi.fn(),
    logStructured: vi.fn(),
    pruneAuditLog: vi.fn(),
    hasLocalMirror: true
}))

/** 镜像表替身（`syncCursor` / 任一业务表同一形状） */
const mirrorTable = {
    where: () => ({
        equals: () => ({ count: async () => (mocks.hasLocalMirror ? 1 : 0) })
    })
}

vi.mock('@nao-todo/infrastructure', () => ({
    // 会话域（ports/session）
    cryptoService: {
        hasKeyBundle: async () => false,
        unlock: async () => undefined,
        lock: () => undefined,
        changePassword: async () => undefined
    },
    deletionService: {
        checkAndCleanExpired: mocks.checkAndCleanExpired,
        resumePendingWipe: async () => false,
        wipeUserData: async () => undefined
    },
    isPlaintextMigrationDone: async () => true,
    runPlaintextMigration: async () => ({ migrated: 0, failed: 0 }),
    readCachedNickname: () => null,
    cacheNickname: () => undefined,
    localSession: {
        getCurrentUserId: mocks.getCurrentUserId,
        setCurrentUserId: mocks.setCurrentUserId,
        clear: () => undefined
    },
    resolveUserIdFromStoredJwt: mocks.resolveUserIdFromStoredJwt,
    // 同步域（ports/sync）
    BUSINESS_TABLES: ['projects', 'tasks'],
    localDatabase: { syncCursor: mirrorTable, table: () => mirrorTable },
    listReminderCandidates: async () => [],
    initSnowflakeEpoch: async () => null,
    getServerTimeOffset: () => 0,
    syncService: {
        restoreMirrorStatus: mocks.restoreMirrorStatus,
        start: mocks.start,
        schedulePush: mocks.schedulePush
    },
    syncStatus: {
        get: () => ({ mirrorPulledAt: null, mirrorTruncated: false }),
        subscribe: () => () => undefined
    },
    syncTracker: { setDirtyListener: mocks.setDirtyListener, countDirty: async () => 0 },
    registerBackfillTriggers: mocks.registerBackfillTriggers,
    // 可观测
    logStructured: mocks.logStructured,
    STRUCTURED_LOG_EVENTS: {
        LIFECYCLE_BOOTSTRAP_STARTED: 'lifecycle.bootstrap.started',
        LIFECYCLE_BOOTSTRAP_COMPLETED: 'lifecycle.bootstrap.completed',
        LIFECYCLE_BOOTSTRAP_FAILED: 'lifecycle.bootstrap.failed'
    },
    pruneAuditLog: mocks.pruneAuditLog
}))

// T122：生产侧用窄子路径导入 ⇒ 逐个注册同名深路径 mock（统一转发上方 barrel mock）
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/session/local-session',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/session/profile-cache',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/crypto/crypto-service',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/deletion/deletion-service',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/migration/plaintext-migration',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/migration/legacy-cipher-self-heal',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/db/local-database',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-local/repos/task-reminder-candidates',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/sync-service',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/sync-status',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/sync-tracker',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/sync-config',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/epoch',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/backfill-triggers',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/persistence-sync/audit-log',
    async () => import('@nao-todo/infrastructure')
)
vi.mock(
    '@nao-todo/infrastructure/src/observability/structured-log',
    async () => import('@nao-todo/infrastructure')
)
// 数据面旁路（本用例不校验它们，只需不触库 / 不弹窗）
vi.mock('@nao-todo/infrastructure/src/persistence-sync/preference-sync', () => ({
    flushPreferenceQueue: async () => ({ pushed: 0, failed: 0 }),
    pullAndMergeUserConfig: async () => undefined
}))
vi.mock('@/components/legacy-cipher-notice', () => ({
    showLegacyCipherRebuiltNotice: mocks.showRebuilt,
    showLegacyCipherBlockedNotice: mocks.showBlocked
}))

const { beforeEnter } = await import('../routes')
const { startWebDataPlane, resetWebDataPlaneForTest, getFirstPullSettled } =
    await import('@/data-plane')
const { useUserStore } = await import('@nao-todo/presentation-identity')

describe('421 P1 · 顺序硬约束 restoreMirrorStatus 早于 start()', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
        resetWebDataPlaneForTest()
        vi.clearAllMocks()
        mocks.resolveUserIdFromStoredJwt.mockReturnValue('u-1')
        mocks.getCurrentUserId.mockReturnValue('u-1')
        mocks.hasLocalMirror = true
        mocks.registerBackfillTriggers.mockReturnValue(mocks.unregister)
        mocks.selfHeal.mockResolvedValue({ action: 'none' })
        // 已认证在线路径（guard 的第三条放行分支）
        localStorage.setItem(USER_JWT_LOCALSTORAGE_KEY, 'jwt')
        useUserStore().setIsAuthenticated(true)
    })

    it('守卫放行（bootstrap → restore）全部早于挂载后数据面 start()', async () => {
        // 真实启动顺序：路由守卫先于挂载；挂载后数据面才启动同步
        await beforeEnter()
        startWebDataPlane()
        await getFirstPullSettled()

        const bootstrapOrder = mocks.checkAndCleanExpired.mock.invocationCallOrder[0]
        const restoreOrder = mocks.restoreMirrorStatus.mock.invocationCallOrder[0]
        const startOrder = mocks.start.mock.invocationCallOrder[0]

        expect(
            restoreOrder,
            'restoreMirrorStatus 必须被调用（否则首帧闪「尚未同步完成」）'
        ).toBeDefined()
        expect(startOrder, 'syncService.start() 必须被调用').toBeDefined()
        expect(
            bootstrapOrder,
            'bootstrap 必须先于 restore（restore 依赖重建后的 localSession）'
        ).toBeDefined()
        expect(bootstrapOrder!).toBeLessThan(restoreOrder!)
        expect(restoreOrder!).toBeLessThan(startOrder!)
    })
})