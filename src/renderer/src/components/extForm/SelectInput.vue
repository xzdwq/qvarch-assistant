<script setup lang="ts">
import type { FormField } from '@shared/extensions/extForm'
import { FORM_UI } from './formUi'

/** One of the variants the extension gave. */
defineProps<{ field: FormField }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <select v-model="value" :class="FORM_UI.field">
    <option v-for="o in field.options" :key="o.value" :value="o.value">{{ o.label }}</option>
  </select>
</template>
