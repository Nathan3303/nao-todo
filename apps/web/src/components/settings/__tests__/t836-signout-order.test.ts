// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { SETTINGS_VIEW_CONTEXT_KEY } from '@/components/settings/context'

/**
 * 421 P1 · 顺序硬约束：主动登出**五步先后**（`use-settings-sign-out`）
 *
 * @description 顺序 = ① 脏队列护栏 + 清库 ⇒ ② `revokeOfflineEntry` ⇒ ③ `userStore.clearAuthData`
 *              ⇒ ④ `clearCredentials()`（= `localSession.clear()` + `cryptoService.lock()`）
 *              ⇒ ⑤ `onSessionBoundary()` ⇒ ⑥ `broadcastSignOut()`。
 *              此前只有「各 1 次」的计数断言与「reason 被清」的效果断言，**没有判序断言** ⇒
 *              顺序被悄悄改动时行为不报错、只会偶发（例：先广播再清 store ⇒ 其它标签收到登出后
 *              本标签仍持旧 store；先清 store 再清授权 ⇒ 特定竞态下离线授权残留）。
 *              本用例在既有五步桩上按 `order` 数组断言**完整序列**。
 *
 * 变异易感（可杀性）：交换任意两步（如 `onSessionBoundary` 与 `broadcastSignOut`）⇒ 序列不等 ⇒ 红。
 */

const mocks = vi.hoisted(() => {
    const order: string[] = []
    return {
        order,
        replace: vi.fn(async () => undefined),
        confirm: vi.fn(async () => [false, null] as [boolean, unknown]),
        signOut: vi.fn(async () => null),
        messageSuccess: vi.fn(),
        messageError: vi.fn(),
        wipe: vi.fn(async () => {
            order.push('wipe')
            return true
        }),
        revokeOfflineEntry: vi.fn(() => {
            order.push('revoke')
        }),
        clearAuthData: vi.fn(() => {
            order.push('store')
        }),
        clearSession: vi.fn(() => {
            order.push('session')
        }),
        lock: vi.fn(() => {
            order.push('lock')
        }),
        clearCredentials: vi.fn(() => {
            order.push('clearCredentials')
        }),
        onSessionBoundary: vi.fn(() => {
            order.push('boundary')
        }),
        broadcast: vi.fn(() => {
            order.push('broadcast')
        }),
        resolveUserIdFromStoredJwt: vi.fn(() => 'u-1')
    }
})

vi.mock('vue-router', () => ({
    useRouter: () => ({
        replace: mocks.replace,
        resolve: () => ({ matched: [{}], fullPath: '/' })
    })
}))

vi.mock('pinia', async (importOriginal) => {
    const actual = await importOriginal<typeof import('pinia')>()
    const { ref } = await import('vue')
    // 本用例只关心「清 store 的位置」⇒ `storeToRefs` 给一个静态 token 即可（不触真实 store）
    return { ...actual, storeToRefs: () => ({ userToken: ref('token') }) }
})

vi.mock('@nao-todo/presentation-identity', () => ({
    useUserStore: () => ({ clearAuthData: mocks.clearAuthData })
}))

vi.mock('@nao-todo/shared/requester/session-boundary', () => ({
    onSessionBoundary: mocks.onSessionBoundary
}))

vi.mock('@/views/auth/offline-entry', () => ({
    revokeOfflineEntry: mocks.revokeOfflineEntry
}))
vi.mock('@/views/auth/sign-out-wipe', () => ({
    wipeLocalDataOnSignOut: mocks.wipe
}))
vi.mock('@/views/auth/sign-out-broadcast', () => ({
    broadcastSignOut: mocks.broadcast
}))

vi.mock('nue-ui', async (importOriginal) => {
    const actual = await importOriginal<typeof import('nue-ui')>()
    return {
        ...actual,
        NueConfirm: mocks.confirm,
        NueMessage: { success: mocks.messageSuccess, error: mocks.messageError }
    }
})

// 会话端口依赖面：只保留「清会话 / 锁 DEK / 解析 userId」三处可观测替身，其余一律空实现
// （⛔ 不得落真实 Dexie：jsdom 无 IndexedDB）
vi.mock('@nao-todo/infrastructure/src/persistence-local/session/local-session', () => ({
    localSession: { clear: mocks.clearSession, getCurrentUserId: () => 'u-1' },
    resolveUserIdFromStoredJwt: mocks.resolveUserIdFromStoredJwt
}))
vi.mock('@nao-todo/infrastructure/src/persistence-local/crypto/crypto-service', () => ({
    cryptoService: { lock: mocks.lock }
}))
vi.mock('@nao-todo/infrastructure/src/persistence-local/deletion/deletion-service', () => ({
    deletionService: { wipeUserData: async () => undefined }
}))
vi.mock('@nao-todo/infrastructure/src/persistence-local/session/profile-cache', () => ({
    readCachedNickname: () => null,
    cacheNickname: () => undefined
}))
vi.mock('@nao-todo/infrastructure/src/persistence-local/migration/plaintext-migration', () => ({
    isPlaintextMigrationDone: async () => true,
    runPlaintextMigration: async () => ({ migrated: 0, failed: 0 })
}))

const { useSettingsSignOut } = await import('@/components/settings/use-settings-sign-out')

const Harness = defineComponent({
    name: 'T836SignOutOrderHarness',
    setup() {
        const { signOut } = useSettingsSignOut()
        return { signOut }
    },
    template: '<button type="button" @click="signOut()">退出登录</button>'
})

let wrapper: VueWrapper | null = null

const mountHarness = (): void => {
    wrapper = mount(Harness, {
        attachTo: document.body,
        global: {
            provide: {
                [SETTINGS_VIEW_CONTEXT_KEY as symbol]: {
                    authUseCase: { signOut: mocks.signOut },
                    userUseCase: {}
                } as never
            }
        }
    })
}

beforeEach(() => {
    mocks.order.length = 0
    vi.clearAllMocks()
    localStorage.clear()
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    document.body.innerHTML = ''
})

describe('421 P1 · 主动登出五步序', () => {
    it('护栏+清库 → 清离线授权 → 清 store → 清会话+锁 DEK → 会话边界 → 广播（严格先后）', async () => {
        mountHarness()
        document.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await flushPromises()

        expect(mocks.wipe, '前置：清库护栏应放行并执行').toHaveBeenCalledTimes(1)
        expect(mocks.broadcast, '前置：登出事实应广播').toHaveBeenCalledTimes(1)
        expect(
            mocks.order,
            `实际顺序：${mocks.order.join(' → ')}（期望 wipe → revoke → store → session → lock → boundary → broadcast）`
        ).toEqual(['wipe', 'revoke', 'store', 'session', 'lock', 'boundary', 'broadcast'])
        expect(mocks.replace).toHaveBeenCalledWith('/auth/signin')
    })
})