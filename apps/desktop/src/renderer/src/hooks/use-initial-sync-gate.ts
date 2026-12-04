/**
 * 初始同步门逻辑（421 P1 · 从 `components/initial-sync-gate.vue` 抽出，**组件只剩 UI**）
 *
 * @description 总函数：任何路径都必须进入且仅进入一个显式终态 ∈ {syncing, failed, ready}
 *              （C-01/C-13）。成败以 `syncPort.start()` 的**运行返回值**判定（C-10/R4：
 *              不再读全局 `lastError`、不再调 `markSyncing`）。失败终态恒含
 *              「重试」+「离线进入」+「登出/重新登录」（C-02/C-06），消除"离线时重试是死路"。
 *              成功路径**不置 `syncing = false`**（F-5：保持 loading 至父级卸载，消除
 *              `loading=false && error=false` 的空渲染帧）。
 *              ⚠️ 时序：本 hook 只调 `start()`（**不并发连调 `pullAll()`** —— 两者共用串行门，
 *              连调会多跑一次全量拉）；启动收敛点 `bootstrapLocalData` 仍由 `AppRoot` 在渲染门前完成。
 * @see docs/adr/2026-09-10-shell-03-offline-availability.md
 * @see docs/reports/2026-12-04-p1-port-mapping.md §三 D1
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { t } from '@nao-todo/shared/locales'
import { recordShellError } from '@/error-observability'
import { syncPort } from '@/hooks/usecases/ports/sync'
import { checkOfflineEntryPrerequisites } from '@/views/auth/offline-prerequisites'

/** 门的事件出口（组件侧转成 `emit`；hook 不持有 router ⇒ 路由跳转唯一点仍是 `AppRoot`） */
export interface InitialSyncGateHandlers {
    onSynced(): void
    onOffline(): void
    onSignOut(): void
}

export interface InitialSyncGate {
    syncing: Ref<boolean>
    failed: Ref<boolean>
    errorMessage: Ref<string>
    isCredentialFailure: ComputedRef<boolean>
    offlineBlocked: Ref<boolean>
    runSync(): Promise<void>
    onEnterOffline(): Promise<void>
    onSignOut(): void
}

export const useInitialSyncGate = (handlers: InitialSyncGateHandlers): InitialSyncGate => {
    const syncing = ref(true)
    const failed = ref(false)
    const errorMessage = ref('')
    // C-34：凭证类失败由结构化字段判定（不再用文案正则；文案变更不影响按钮可用性）
    const credentialFailure = ref(false)
    // C-62：本地事实预检不通过时的显式出口提示（不静默回落）
    const offlineBlocked = ref(false)

    /**
     * 凭证类失败（C-06/C-23/C-34）：会话失效 ⇒ 主按钮语义切「重新登录」，
     * 且**不得提供「离线进入」**（用无效凭证进壳属安全绕过）
     */
    const isCredentialFailure = computed(() => credentialFailure.value)

    /**
     * 执行初始同步（先拉后推，单运行边界）
     * @description 总函数（C-26）：成功/失败/异常/悬挂均进显式终态；成败以运行返回值判定；
     *              失败展示 `lastError`（文案家族见 C-12，禁拼异常/URL）；
     *              意外异常（含 start() reject）必须落 `failed` 终态并走 C-27 打点，
     *              **禁止 `syncing` 永久 true**；成功路径保持 loading（F-5）。
     */
    const runSync = async (): Promise<void> => {
        syncing.value = true
        failed.value = false
        errorMessage.value = ''
        credentialFailure.value = false
        offlineBlocked.value = false
        try {
            const result = await syncPort.start()
            if (result.ok) {
                // F-5：不置 syncing=false —— 保持 loading 至父级卸载，杜绝空渲染帧
                handlers.onSynced()
                return
            }
            failed.value = true
            // C-34：以运行结果的结构化字段判定凭证类失败
            credentialFailure.value = result.credentialFailure === true
            errorMessage.value = result.lastError ?? ''
        } catch (err) {
            // 意外异常（B-02）：中性文案 + 结构化记录，不因异常停在 syncing
            recordShellError('sync-gate:start', err)
            failed.value = true
            errorMessage.value = t('common.loadFailed')
        } finally {
            // 成功路径保持 loading；失败/异常必须退出 loading（有限时间达终态）
            if (failed.value) syncing.value = false
        }
    }

    /**
     * 离线进入：以本地数据继续（D-1/D-3）
     * @description 仅回调意图（B-1：路由跳转唯一点 = AppRoot，gate 不得 import router）。
     *              C-62：点击后先预检本地事实条件（JWT 可解析 + 会话一致 + 本地镜像存在）；
     *              不满足⇒显式文案 + 动作（重试/重新登录），原因码入结构化日志（无 PII），
     *              **不得静默回落**。
     */
    const onEnterOffline = async (): Promise<void> => {
        const prerequisites = await checkOfflineEntryPrerequisites()
        if (!prerequisites.ok) {
            offlineBlocked.value = true
            recordShellError('sync-gate:offline-prerequisites', `原因码=${prerequisites.reason}`)
            return
        }
        offlineBlocked.value = false
        handlers.onOffline()
    }

    void runSync()

    return {
        syncing,
        failed,
        errorMessage,
        isCredentialFailure,
        offlineBlocked,
        runSync,
        onEnterOffline,
        // 登出/重新登录：仅回调意图（清认证 + 清库 + 跳转统一由 AppRoot 编排，保证脏队列护栏先于清库）
        onSignOut: () => handlers.onSignOut()
    }
}