<script setup lang="ts">
import { FORM_UI } from './formUi'

/** A text of many lines (Enter — a new line; Ctrl+Enter accepts the form). */
const value = defineModel<string>({ required: true })
</script>

<template>
  <textarea v-model="value" :class="FORM_UI.field" class="tw:h-90! tw:py-6! tw:resize-y tw:leading-[1.45]" title="Ctrl+Enter — принять" />
</template>
