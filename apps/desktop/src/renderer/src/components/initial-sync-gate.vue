<script setup lang="ts">
/**
 * 初始同步门 —— SHELL-03 终态完备化（421 P1：逻辑已移入 `hooks/use-initial-sync-gate.ts`）
 *
 * @description **组件只剩 UI**：三终态渲染 + 失败出口（重试 / 离线进入 / 登出）。
 *              成败判定（按同步端口 `start()` 的运行返回值）、离线事实预检、结构化打点全在 hook 内；
 *              本文件 ⛔ 不 import 端口 / infra（守卫与自查均为 0 行）。
 * @see docs/adr/2026-09-10-shell-03-offline-availability.md
 * @see docs/reports/2026-12-04-p1-port-mapping.md §三 D1
 */
import { LoadingError } from '@nao-todo/shared/components/loading-error'
import { t } from '@nao-todo/shared/locales'
// ⛔ 不用 `@/hooks/*`：根 `vite.config.ts` 的 `@` 别名指向 `apps/web/src`，
//    桌面组件在根 vitest 下会解析错目录（桌面构建有 `@/hooks` 别名、测试环境没有）⇒ 必须走相对路径
import { useInitialSyncGate } from '../hooks/use-initial-sync-gate'

defineOptions({ name: 'InitialSyncGate' })

/**
 * @emits synced 同步成功（门通过，路由由来路决定）
 * @emits offline 用户显式选择「离线进入」（**只表达意图**；路由跳转归 AppRoot，见 ADR 附录 B-1）
 * @emits signOut 用户选择登出/重新登录（同样由 AppRoot 显式跳转）
 */
const emit = defineEmits<{
    (e: 'synced'): void
    (e: 'offline'): void
    (e: 'signOut'): void
}>()

const {
    syncing,
    failed,
    errorMessage,
    isCredentialFailure,
    offlineBlocked,
    runSync,
    onEnterOffline,
    onSignOut
} = useInitialSyncGate({
    onSynced: () => emit('synced'),
    onOffline: () => emit('offline'),
    onSignOut: () => emit('signOut')
})
</script>

<template>
    <nue-main class="initial-sync-gate">
        <LoadingError
            :loading="syncing"
            loading-message="正在同步数据…"
            :error="failed"
            :error-message="errorMessage"
        >
            <template #error>
                <nue-div align="center" gap="0.75rem" vertical>
                    <nue-text size="var(--nue-text-sm)">{{ errorMessage }}</nue-text>
                    <nue-button theme="primary" @click="runSync">重试</nue-button>
                    <!-- C-23：凭证类失败不得提供「离线进入」（隐藏，避免死按钮） -->
                    <nue-button
                        v-if="!isCredentialFailure"
                        theme="secondary"
                        @click="onEnterOffline"
                    >
                        {{ t('gate.enterOffline') }}
                    </nue-button>
                    <!-- C-29：四条件预检不通过的显式出口（不静默回落） -->
                    <nue-text
                        v-if="offlineBlocked"
                        size="var(--nue-text-xs)"
                        class="offline-blocked"
                    >
                        {{ t('gate.offlineUnavailable') }}
                    </nue-text>
                    <nue-button size="small" theme="pure" @click="onSignOut">
                        {{ isCredentialFailure ? t('gate.signInAgain') : '登出用户' }}
                    </nue-button>
                </nue-div>
            </template>
        </LoadingError>
    </nue-main>
</template>

<style scoped>
.initial-sync-gate {
    height: 100vh;
    width: 100%;
}
</style>