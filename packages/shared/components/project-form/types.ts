import type { NullableString } from '@nao-todo/kernel'

export type ProjectFormVO = {
    icon: string
    name: string
    description?: NullableString
}

export type ProjectFormProps = {
    modelValue: ProjectFormVO
    disabled?: boolean
    isNameEmpty?: boolean
}

export type ProjectFormEmits = {
    (e: 'update:modelValue', value: ProjectFormVO): void
}