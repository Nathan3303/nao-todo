<script setup lang="ts">
/**
 * 解锁门（本地数据解锁）—— SHELL-03 终态完备化（421 P1：逻辑已移入 `hooks/use-unlock-gate.ts`）
 *
 * @description **组件只剩 UI**：三终态（checking / ready / error）穷尽渲染 + 密码/迁移/自助解锁入口。
 *              本地就绪判据、加解锁、迁移、重建、登出编排全在 hook 内（会话端口 / 同步端口）；
 *              本文件 ⛔ 不 import 端口 / infra（守卫与自查均为 0 行）。
 * @see docs/adr/2026-09-10-shell-03-offline-availability.md
 * @see docs/reports/2026-12-04-p1-port-mapping.md §三 D2
 */
import { Loading as LoadingComp } from '@nao-todo/shared/components/loading'
import { t } from '@nao-todo/shared/locales'
import { UserInitialAvatar } from '@nao-todo/presentation-identity'
// ⛔ 不用 `@/hooks/*`：根 `vite.config.ts` 的 `@` 别名指向 `apps/web/src`，
//    桌面组件在根 vitest 下会解析错目录（桌面构建有 `@/hooks` 别名、测试环境没有）⇒ 必须走相对路径
import { useUnlockGate } from '../hooks/use-unlock-gate'

defineOptions({ name: 'UnlockGate' })

const emit = defineEmits<{ (e: 'unlocked'): void }>()

const {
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
} = useUnlockGate(() => emit('unlocked'))
</script>

<template>
    <nue-container class="unlock-gate" theme="unlock-gate">
        <!-- ① 本地检查中（亚秒级，C-04） -->
        <template v-if="phase === 'checking'">
            <loading-comp placeholder="正在检查本地数据 ..." />
        </template>
        <!-- ② 可解锁（profile 有则真值、无则缓存首字母/图标占位；离线显示「离线」小字） -->
        <template v-else-if="phase === 'ready'">
            <nue-header>
                <nue-div align="center" gap="0.5rem" vertical>
                    <user-initial-avatar
                        :nickname="displayNickname"
                        :src="avatarSrc"
                        :label="identityLabel"
                        size="4rem"
                    />
                    <nue-text v-if="displayNickname" weight="bold" size="1.25rem">
                        {{ displayNickname }}
                    </nue-text>
                    <nue-text v-if="isOffline && displayNickname" class="unlock-gate__offline">
                        {{ t('identity.offline') }}
                    </nue-text>
                    <nue-text v-if="profile?.email" color="gray" size="0.875rem">
                        {{ profile.email }}
                    </nue-text>
                </nue-div>
            </nue-header>
            <nue-main>
                <nue-content @keydown.enter="onSubmit">
                    <form autocomplete="off" name="NaoTodoUnlockForm">
                        <nue-div vertical>
                            <nue-text
                                v-if="migrationPending"
                                class="unlock-gate__pending"
                                size="0.875rem"
                            >
                                本地数据待升级：需输入密码完成明文迁移
                            </nue-text>
                            <nue-input
                                v-if="!recoveryMode"
                                v-model="password"
                                :disabled="unlocking || migrating"
                                allow-show-password
                                placeholder="输入密码解锁"
                                type="password"
                            />
                            <nue-input
                                v-else
                                v-model="oldPassword"
                                :disabled="recovering"
                                allow-show-password
                                placeholder="输入旧密码（改密前使用过的密码）"
                                type="password"
                            />
                            <nue-text
                                v-if="!recoveryMode"
                                class="unlock-gate__recovery-hint"
                                size="0.875rem"
                            >
                                {{
                                    unlockFailed
                                        ? '本地数据未能解锁（可能在其他设备改过密码）'
                                        : '在其他设备改过密码？'
                                }}
                                可用旧密码解锁（之后会自动改用新密码），或用「重建本地数据」从云端重新开始
                            </nue-text>
                            <nue-button
                                v-if="!recoveryMode"
                                :loading="migrating || unlocking"
                                :disabled="unlocking || migrating"
                                theme="primary"
                                type="submit"
                                @click="onSubmit"
                                >解锁</nue-button
                            >
                            <nue-button
                                v-else
                                :loading="recovering"
                                :disabled="recovering"
                                theme="primary"
                                type="submit"
                                @click="onRecover"
                                >用旧密码解锁</nue-button
                            >
                            <nue-button
                                v-if="!recoveryMode"
                                :disabled="unlocking || migrating"
                                size="small"
                                theme="pure"
                                @click="enterRecovery"
                                >用旧密码解锁</nue-button
                            >
                            <nue-button
                                :disabled="rebuilding"
                                size="small"
                                theme="pure"
                                @click="onRebuild"
                                >重建本地数据</nue-button
                            >
                            <nue-button
                                v-if="migrationPending"
                                :disabled="unlocking || migrating"
                                size="small"
                                theme="pure"
                                @click="onUnlock"
                            >
                                跳过迁移
                            </nue-button>
                            <nue-button
                                :disabled="unlocking || migrating"
                                size="small"
                                theme="pure"
                                @click="onSignOut"
                            >
                                登出用户
                            </nue-button>
                        </nue-div>
                    </form>
                </nue-content>
            </nue-main>
            <nue-footer>
                <nue-text align="center" size="0.875rem" color="red">{{ error }}</nue-text>
            </nue-footer>
        </template>
        <!-- ③ 本地失败（C-02：重试 + 登出/重新登录；C-01：v-else 兜底，不落空） -->
        <template v-else>
            <nue-main>
                <nue-content>
                    <nue-div vertical align="center" gap="0.75rem">
                        <nue-text size="0.875rem">{{ error }}</nue-text>
                        <nue-button theme="primary" @click="checkLocal">重试</nue-button>
                        <nue-button size="small" theme="pure" @click="onSignOut">
                            登出用户
                        </nue-button>
                    </nue-div>
                </nue-content>
            </nue-main>
        </template>
    </nue-container>
</template>

<style scoped>
.nue-container--unlock-gate {
    align-items: center;
    justify-content: center;
    gap: var(--nue-gap-md);
    width: 20rem;
    height: 100vh;
    margin: 0 auto;

    > .nue-header {
        border: none;
        align-items: center;
        justify-content: center;
        height: auto;
    }

    > .nue-main {
        border: none;
        height: auto;
        align-items: center;
        justify-content: center;
        flex: none;

        .nue-button--pure {
            margin: 0 auto;
        }
    }

    > .nue-footer {
        flex-direction: column;
        border: none;
        align-items: center;
        justify-content: center;
        height: auto;
        min-height: 1.25rem;
        font-size: var(--nue-text-sm);
        color: var(--nue-primary-color-600);
    }

    /* 离线小字（C-18：解锁门用可见文案承载"离线"语义，i18n 键） */
    .unlock-gate__offline {
        color: var(--nue-secondary-text-color);
        font-size: var(--nue-text-sm);
    }

    /* 待升级提示（AC4：历史密文未迁移的可见标注） */
    .unlock-gate__pending {
        color: var(--nue-warning-color-60);
        text-align: center;
    }

    /* 解锁失败的自助说明（DEF-91：不得说成「密码错」，给出可自助的下一步） */
    .unlock-gate__recovery-hint {
        color: var(--nue-secondary-text-color);
        text-align: center;
        line-height: 1.5;
    }
}
</style>