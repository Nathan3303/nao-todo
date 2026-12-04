/**
 * 会话 / 凭证 / 加解锁端口（421 P1 · 层边界收口）
 *
 * @description 逐方法转发 `persistence-local` 既有导出，**不做加工**。`clearCredentials` =
 *              `localSession.clear() + cryptoService.lock()` **两条原语**，⛔ 不含导航 / 广播 /
 *              清 store / 复位轮换窗（那些留在 `@/session-end` 与各调用点，顺序不变）。
 *              动态加载（旧密文自愈）收在本文件，调用点不再写 `import()`。
 * @see docs/reports/2026-12-04-p1-port-mapping.md §2.2
 */
import { cryptoService } from '@nao-todo/infrastructure/src/persistence-local/crypto/crypto-service'
import { deletionService } from '@nao-todo/infrastructure/src/persistence-local/deletion/deletion-service'
import type { LegacyCipherSelfHealOutcome } from '@nao-todo/infrastructure/src/persistence-local/migration/legacy-cipher-self-heal'
import {
    isPlaintextMigrationDone,
    runPlaintextMigration
} from '@nao-todo/infrastructure/src/persistence-local/migration/plaintext-migration'
import {
    cacheNickname,
    readCachedNickname
} from '@nao-todo/infrastructure/src/persistence-local/session/profile-cache'
import {
    localSession,
    resolveUserIdFromStoredJwt
} from '@nao-todo/infrastructure/src/persistence-local/session/local-session'

export type { LegacyCipherSelfHealOutcome }

export interface SessionPort {
    /** 当前会话用户 ID（可空口径） */
    currentUserId(): string | null
    /** 从已保存 JWT 解析用户 ID（无 JWT / 解析失败 ⇒ null） */
    resolveUserIdFromJwt(): string | null
    /** 离线身份缓存里的昵称 */
    readCachedNickname(): string | null
    /** 写离线身份缓存（只写昵称） */
    cacheNickname(nickname: string): void
    /** 清会话 + 锁内存 DEK（= `localSession.clear() + cryptoService.lock()`） */
    clearCredentials(): void
    /** 按用户清空本地全部数据（C-52 单一真源） */
    wipeUserData(userId: string): Promise<void>
    /** 是否存在本地密钥包 */
    hasKeyBundle(userId: string): Promise<boolean>
    /** 密码解锁本地数据 */
    unlock(userId: string, password: string): Promise<void>
    /** 改密后重包本地密钥包 */
    changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void>
    /** 锁内存 DEK */
    lock(): void
    /** 明文迁移是否已完成 */
    isPlaintextMigrationDone(userId: string): Promise<boolean>
    /** 执行明文迁移（返回值既有消费方丢弃） */
    runPlaintextMigration(userId: string): Promise<void>
    /** 一次性自愈旧密文残留（动态加载收在本文件内） */
    selfHealLegacyCipher(userId: string): Promise<LegacyCipherSelfHealOutcome>
}

/** 会话 / 凭证端口实现（web；desktop 经同名文件一行 re-export） */
export const sessionPort: SessionPort = {
    currentUserId: () => localSession.getCurrentUserId(),
    resolveUserIdFromJwt: () => resolveUserIdFromStoredJwt(),
    readCachedNickname: () => readCachedNickname(),
    cacheNickname: (nickname) => cacheNickname(nickname),
    clearCredentials: () => {
        localSession.clear()
        cryptoService.lock()
    },
    wipeUserData: (userId) => deletionService.wipeUserData(userId),
    hasKeyBundle: (userId) => cryptoService.hasKeyBundle(userId),
    unlock: (userId, password) => cryptoService.unlock(userId, password),
    changePassword: (userId, oldPassword, newPassword) =>
        cryptoService.changePassword(userId, oldPassword, newPassword),
    lock: () => cryptoService.lock(),
    isPlaintextMigrationDone: (userId) => isPlaintextMigrationDone(userId),
    runPlaintextMigration: async (userId) => {
        await runPlaintextMigration(userId)
    },
    // 按需加载（既有 `unlock-gate` 的动态 import 语义原样收进端口，启动期不拉入自愈模块）
    selfHealLegacyCipher: async (userId) => {
        const { selfHealLegacyCipherMirror } =
            await import('@nao-todo/infrastructure/src/persistence-local/migration/legacy-cipher-self-heal')
        return selfHealLegacyCipherMirror(userId)
    }
}