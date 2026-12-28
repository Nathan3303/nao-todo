<script setup lang="ts">
import { t } from '@nao-todo/shared/locales'

defineOptions({ name: 'TaskArchivedBadge' })
withDefaults(defineProps<{ label?: string; small?: boolean }>(), { small: false })
</script>

<template>
    <span
        class="task-archived-badge"
        :class="{ 'task-archived-badge--small': small }"
        data-archived-badge
    >
        <nue-icon name="archive" size="12px" aria-hidden="true" />
        <span class="task-archived-badge__text">{{ label || t('common.archived') }}</span>
    </span>
</template>

<style scoped>
/* 归档状态三重冗余：图标 + 文案「已归档」+ 中性弱化色（T885） */
.task-archived-badge {
    display: inline-flex;
    align-items: center;
    gap: var(--nue-gap-2xs);
    padding: var(--nue-padding-2xs);
    border-radius: var(--nue-radius-sm);
    font-size: var(--nue-text-xs);
    font-weight: 500;
    line-height: 1;
    color: var(--nue-primary-color-700);
    background-color: var(--nue-primary-color-200);
    white-space: nowrap;
}
.task-archived-badge--small {
    font-size: var(--nue-text-2xs);
}
.task-archived-badge :deep(.nue-icon) {
    color: var(--nue-primary-color-600);
    flex: none;
}
</style>