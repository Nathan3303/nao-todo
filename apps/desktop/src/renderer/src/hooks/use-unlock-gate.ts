/**
 * 解锁门逻辑（421 P1 · 从 `components/unlock-gate.vue` 抽出，**组件只剩 UI**）
 *
 * @description 总函数：任何路径都必须进入且仅进入一个显式终态 ∈ {checking, ready, error}
 *              （C-01：组件侧 `v-else` 兜底，禁止"无匹配 ⇒ 渲染空"）。
 *              就绪判据**只用本地事实**（JWT 解析 + 密钥包 + 本地库；C-04），网络 profile 只在
 *              ready 之后异步加载、失败静默（C-03），缺失时身份区降级：缓存昵称首字母头像（离线）
 *              → 无缓存则通用图标占位（C-18/C-20）；失败终态恒含「重试」+「登出」（C-02）。
 *
 *              421 P1 口径（端口化）：
 *              - 本地能力全经 `sessionPort`（`resolveUserIdFromJwt` / `hasKeyBundle` /
 *                `isPlaintextMigrationDone` / `runPlaintextMigration` / `unlock` / `changePassword` /
 *                `clearCredentials` / `readCachedNickname` / `selfHealLegacyCipher`）；
 *              - 同步能力经 `syncPort`（`initSnowflakeEpoch` / `pullAll`）；
 *              - ⚠️ `selfHealLegacyCipher` **传门内 `userId`**（不是端口内部 `currentUserId`）；
 *              - ⚠️ `pullAll()` 只用于「重建本地数据」，与 `start()` **不并发连调**（共用串行门，
 *                连调会多跑一次全量拉）；
 *              - 登出顺序不变：`revokeOfflineEntry` → `userStore.clearAuthData` →
 *                `clearCredentials()` → `onSessionBoundary()`。
 * @see docs/adr/2026-09-10-shell-03-offline-availability.md
 * @see docs/reports/2026-12-04-p1-port-mapping.md §三 D2
 */
import { computed, onMounted, ref, type ComputedRef, type Ref } from 'vue'
import { storeToRefs } from 'pinia'
import { NueConfirm } from 'nue-ui'
import { useUserStore } from '@nao-todo/presentation-identity'
import type { UserViewObject } from '@nao-todo/domain-identity'
import { onSessionBoundary } from '@nao-todo/shared/requester/session-boundary'
import { getAvatarSrc } from '@nao-todo/shared/utils/avatar'
import { t } from '@nao-todo/shared/locales'
import { sessionPort } from '@/hooks/usecases/ports/session'
import { syncPort } from '@/hooks/usecases/ports/sync'
import { useUserUseCase } from '@/hooks/usecases'
import { wipeLocalDataOnSignOut } from '@/views/auth/sign-out-wipe'

/** 终态机（C-01/C-13：checking / ready / error 三态穷尽） */
export type UnlockPhase = 'checking' | 'ready' | 'error'

export interface UnlockGate {
    phase: Ref<UnlockPhase>
    password: Ref<string>
    error: Ref<string>
    unlocking: Ref<boolean>
    migrating: Ref<boolean>
    unlockFailed: Ref<boolean>
    migrationPending: Ref<boolean>
    recoveryMode: Ref<boolean>
    oldPassword: Ref<string>
    recovering: Ref<boolean>
    rebuilding: Ref<boolean>
    profile: Ref<UserViewObject | null>
    isOffline: ComputedRef<boolean>
    displayNickname: ComputedRef<string>
    avatarSrc: ComputedRef<string>
    identityLabel: ComputedRef<string>
    checkLocal(): Promise<void>
    enterRecovery(): void
    onRecover(): Promise<void>
    onRebuild(): Promise<void>
    onUnlock(): Promise<void>
    onSubmit(): void
    onSignOut(): Promise<void>
}

/** 旧密码自助解锁的尝试上限与退避（DEF-91 / D3-B：本地 3 次上限 + 退避） */
const RECOVERY_MAX_ATTEMPTS = 3
const RECOVERY_LOCK_MS = 30_000

/**
 * @param onUnlocked 门放行回调（组件侧转成 `emit('unlocked')`；hook 不持有 router）
 */
export const useUnlockGate = (onUnlocked: () => void): UnlockGate => {
    const userStore = useUserStore()
    const { profile, userToken } = storeToRefs(userStore)

    const phase = ref<UnlockPhase>('checking')
    const password = ref('')
    const error = ref('')
    const unlocking = ref(false)
    const migrating = ref(false)
    /** 解锁失败终态（DEF-91：出现旧密码 / 重建两个可自助出口） */
    const unlockFailed = ref(false)
    /** 有历史密文库且尚未明文迁移 ⇒ 需密码解锁并（可选）升级；未迁移即 UI 标「待升级」（AC4） */
    const migrationPending = ref(false)
    const userId = ref<string | null>(null)
    /** 离线昵称缓存（解锁前可读；SHELL-03 C-15…C-21） */
    const cachedNickname = ref('')

    // @computed 身份呈现（C-03/C-18：profile 有则真值，无则缓存首字母/图标占位）
    const isOffline = computed(() => !profile.value?.nickname)
    const displayNickname = computed(() => profile.value?.nickname ?? cachedNickname.value)
    const avatarSrc = computed(() => getAvatarSrc(profile.value?.avatar || '', userToken.value))
    const identityLabel = computed(() => {
        const name = displayNickname.value
        if (!name) return ''
        return isOffline.value ? t('identity.offlineName', { name }) : name
    })

    /**
     * 本地就绪判据（C-04：亚秒级、不依赖网络）
     * @description 失败（本地库/密钥包读取异常）⇒ error 终态（重试 + 登出）
     */
    const checkLocal = async (): Promise<void> => {
        phase.value = 'checking'
        error.value = ''
        try {
            // 从已保存的 JWT 解析当前用户；未登录（无 JWT）直接放行到登录页
            const currentUserId = sessionPort.resolveUserIdFromJwt()
            if (!currentUserId) {
                phase.value = 'ready'
                onUnlocked()
                return
            }
            // 注：`localSession` 重建与注销到期清理已收敛至 `bootstrapLocalData`（C-61；AppRoot 渲染门前 await）
            userId.value = currentUserId
            cachedNickname.value = sessionPort.readCachedNickname() ?? ''
            // 冷启动（已有 JWT）：刷新后端雪花 Epoch（失败回退缓存/默认，不阻塞）
            void syncPort.initSnowflakeEpoch()
            // 无密钥包 = 该用户首次使用，直接放行（首次登录时由 signIn 建立密钥包）
            const hasBundle = await sessionPort.hasKeyBundle(currentUserId)
            // 已有密钥包但已完成明文迁移 ⇒ 无需密码直接进入（AC1b/AC2：重启后不再需要密码）
            const migrated = hasBundle
                ? await sessionPort.isPlaintextMigrationDone(currentUserId)
                : false
            phase.value = 'ready'
            if (!hasBundle || migrated) {
                onUnlocked()
                return
            }
            // 有历史密文库且未迁移：保留一次性迁移提示入口（C-51；长期保留，本仓无遥测）
            migrationPending.value = true
        } catch (localErr) {
            console.error('[desktop] 解锁门本地检查失败', localErr)
            error.value = '本地数据检查失败，请重试或重新登录'
            phase.value = 'error'
        }
    }

    /**
     * 拉取用户资料（C-03：就绪后异步、失败静默；成功时由装配层写入昵称缓存，C-21）
     */
    const loadProfile = async (): Promise<void> => {
        try {
            const [vo] = await useUserUseCase(userStore).loadUserProfile()
            if (vo?.nickname) cachedNickname.value = vo.nickname
        } catch {
            // 离线/后端不可达：静默（身份区保持缓存首字母或图标占位）
        }
    }

    onMounted(async () => {
        await checkLocal()
        // 本地就绪后异步取 profile：不阻塞解锁 UI（网络最坏 15.9s 见 ADR §1.3）
        if (phase.value === 'ready') void loadProfile()
    })

    /** 密码解锁（不含迁移）；成功返回 true */
    const doUnlock = async (): Promise<boolean> => {
        if (!password.value) {
            error.value = '请输入密码'
            return false
        }
        if (!userId.value) {
            error.value = '无法识别当前用户，请重新登录'
            return false
        }
        unlocking.value = true
        error.value = ''
        try {
            await sessionPort.unlock(userId.value, password.value)
            unlockFailed.value = false
            return true
        } catch {
            // DEF-91：不得说成「密码错」——多数场景是**他设备改密后本地密钥包仍是旧密码包裹**
            unlockFailed.value = true
            error.value = '本地数据未能解锁（可能在其他设备改过密码）'
            return false
        } finally {
            unlocking.value = false
        }
    }

    const recoveryAttempts = ref(0)
    const recoveryBlockedUntil = ref(0)
    const recoveryMode = ref(false)
    const oldPassword = ref('')
    /** 进入旧密码模式时暂存「本次登录的新密码」（重包目标；不依赖输入框当前值） */
    const pendingNewPassword = ref('')
    const recovering = ref(false)
    const rebuilding = ref(false)

    /** 进入旧密码自助解锁（失败终态的可见出口之一） */
    const enterRecovery = (): void => {
        recoveryMode.value = true
        // 记住失败时使用的新密码作为重包目标（切到旧密码输入后不再依赖原输入框）
        pendingNewPassword.value = password.value
        oldPassword.value = ''
        error.value = ''
    }

    /**
     * 用旧密码解锁，并用**本次登录的新密码**重新包裹（D3-B：无损、成功后不再需要旧密码）
     * @description 3 次上限 + 30s 退避：防止把服务端账号密码当成本地密钥包口令反复试探。
     */
    const onRecover = async (): Promise<void> => {
        if (!userId.value) {
            error.value = '无法识别当前用户，请重新登录'
            return
        }
        if (!oldPassword.value) {
            error.value = '请输入旧密码'
            return
        }
        if (recoveryAttempts.value >= RECOVERY_MAX_ATTEMPTS) {
            recoveryBlockedUntil.value = Date.now() + RECOVERY_LOCK_MS
            error.value = '尝试次数过多，请稍后再试，或使用「重建本地数据」'
            return
        }
        if (Date.now() < recoveryBlockedUntil.value) {
            error.value = '尝试次数过多，请稍后再试，或使用「重建本地数据」'
            return
        }
        recovering.value = true
        error.value = ''
        try {
            await sessionPort.unlock(userId.value, oldPassword.value)
        } catch {
            recoveryAttempts.value += 1
            error.value = '旧密码不正确，无法解锁本地数据'
            recovering.value = false
            return
        }
        try {
            if (pendingNewPassword.value) {
                await sessionPort.changePassword(
                    userId.value,
                    oldPassword.value,
                    pendingNewPassword.value
                )
            }
        } catch (rewrapErr) {
            // 重包失败不阻断进入（已解锁即可读写）；下次改密/登录会再重包
            console.error('[desktop] 本地密钥包重包失败（已放行）', rewrapErr)
        } finally {
            recovering.value = false
        }
        recoveryAttempts.value = 0
        unlockFailed.value = false
        onUnlocked()
    }

    /**
     * 重建本地数据兜底（D3-D）：二次确认后抛弃本地库并全量重拉
     * @description 唯一不可逆开关（C-51）：取消 ⇒ **零副作用**（不清会话、不锁、不重建、不进入）。
     */
    const onRebuild = async (): Promise<void> => {
        if (!userId.value) return
        const [isByCancel] = await NueConfirm({
            title: '重建本地数据？',
            content: '将清空本机缓存并从云端重新下载；未同步的本地改动会丢失。',
            confirmButtonText: '重建',
            cancelButtonText: '取消'
        })
        if (isByCancel) return
        rebuilding.value = true
        error.value = ''
        try {
            // 既有护栏（C-54 同口径）：未回传写入会阻塞重建
            if (!(await wipeLocalDataOnSignOut(userId.value))) {
                error.value = '仍有未同步的修改，请先联网同步后再重建'
                return
            }
            // 复用 C-68 一次性自愈 + 全量重拉（不新造重建路径）；自愈模块仍由端口按需加载
            await sessionPort.selfHealLegacyCipher(userId.value)
            await syncPort.pullAll()
            unlockFailed.value = false
            onUnlocked()
        } catch (rebuildErr) {
            console.error('[desktop] 本地数据重建失败', rebuildErr)
            error.value = '重建失败，请检查网络后重试'
        } finally {
            rebuilding.value = false
        }
    }

    /** 仅解锁（保留历史密文，UI 持续标「待升级」） */
    const onUnlock = async (): Promise<void> => {
        if (await doUnlock()) onUnlocked()
    }

    /** 解锁并完成明文迁移（C-47/C-56：迁移在启动门内、主界面挂载前完成） */
    const onUnlockAndMigrate = async (): Promise<void> => {
        if (!(await doUnlock())) return
        if (!userId.value) return
        migrating.value = true
        error.value = ''
        try {
            await sessionPort.runPlaintextMigration(userId.value)
            onUnlocked()
        } catch (migrateErr) {
            console.error('[desktop] 本地明文迁移失败', migrateErr)
            error.value = '本地数据迁移失败，请重试或选择稍后升级'
        } finally {
            migrating.value = false
        }
    }

    /** 回车提交：旧密码模式提交旧密码；待迁移时走「解锁并升级」 */
    const onSubmit = (): void => {
        if (recoveryMode.value) void onRecover()
        else if (migrationPending.value) void onUnlockAndMigrate()
        else void onUnlock()
    }

    /**
     * 登出当前用户：清 JWT/本地会话/内存密钥，放行后由 App 引导至登录页
     * @description C-54/C-52：清认证前先跑脏队列护栏 + `wipeUserData`（与 `AppRoot.onSignOut` 同口径）。
     *              本门位于 AppRoot 之前，`userId` 取自本地检查结果（`checkLocal` 已置）；
     *              本地检查失败（`userId` 为空）⇒ 跳过清库。护栏取消 ⇒ 中止（保留会话与本地数据）。
     */
    const onSignOut = async (): Promise<void> => {
        const [isByCancel] = await NueConfirm({
            title: '确认登出吗？',
            content: '登出后将清除本次会话密钥，需重新登录才能访问本地数据。',
            confirmButtonText: '登出',
            cancelButtonText: '取消'
        })
        if (isByCancel) return
        if (userId.value && !(await wipeLocalDataOnSignOut(userId.value))) return
        userStore.clearAuthData()
        // 顺序不变：清会话 + 锁 DEK（端口 2 步）
        sessionPort.clearCredentials()
        // T599（`F1`）/ `DEF-123`：主动登出 ≠ 会话失效 ⇒ 清失效类别（下次登录页不得误报「已过期」）+ 复位冲突计数
        // ⇒ 统一走会话边界入口
        onSessionBoundary()
        onUnlocked()
    }

    return {
        phase,
        password,
        error,
        unlocking,
        migrating,
        unlockFailed,
        migrationPending,
        recoveryMode,
        oldPassword,
        recovering,
        rebuilding,
        profile,
        isOffline,
        displayNickname,
        avatarSrc,
        identityLabel,
        checkLocal,
        enterRecovery,
        onRecover,
        onRebuild,
        onUnlock,
        onSubmit,
        onSignOut
    }
}