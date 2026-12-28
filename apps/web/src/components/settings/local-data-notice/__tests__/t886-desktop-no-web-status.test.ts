// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vite-plus/test'
import { mount } from '@vue/test-utils'
import { NueDiv, NueText } from 'nue-ui'
import { setLocale, t } from '@nao-todo/shared/locales'

/**
 * T886-07 AC5 桌面端设置页不渲染 Web 专属持久化文案
 */

vi.mock('@/hooks/use-storage-persistence', async () => {
    const { ref } = await import('vue')
    return {
        useStoragePersistence: () => ({
            applies: false,
            status: ref('unsupported'),
            init: vi.fn(async () => undefined)
        })
    }
})

import SettingsLocalDataNotice from '../index.vue'

describe('T886-07 AC5 桌面端设置页无 Web 专属持久化文案', () => {
    it('applies=false ⇒ 不渲染持久化状态行，既有本地数据声明仍在', () => {
        setLocale('zh-CN')
        const wrapper = mount(SettingsLocalDataNotice, {
            global: { components: { 'nue-div': NueDiv, 'nue-text': NueText } }
        })
        expect(wrapper.find('[data-storage-retention-status]').exists()).toBe(false)
        const text = wrapper.text()
        expect(text).toContain(t('settings.localData.plaintext'))
        expect(text).not.toContain(t('settings.localData.storageRetention.granted'))
        expect(text).not.toContain(t('settings.localData.storageRetention.notGranted'))
        expect(text).not.toContain(t('settings.localData.storageRetention.unsupported'))
        expect(text).not.toContain(t('settings.localData.storageRetention.checking'))
    })
})