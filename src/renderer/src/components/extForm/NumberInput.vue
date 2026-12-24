<script setup lang="ts">
import { ref } from 'vue'
import { FORM_UI } from './formUi'

/** A number, a comma taken as a point (nothing typed — none; what is not a number — said so by the form). */
const value = defineModel<number | null>({ required: true })
const text = ref(value.value === null ? '' : String(value.value))
function typed(): void {
  const s = text.value.replace(',', '.').replace(/\s+/g, '')
  value.value = s ? Number(s) : null
}
</script>

<template>
  <input v-model="text" :class="FORM_UI.field" class="tw:w-120!" inputmode="decimal" spellcheck="false" @input="typed" />
</template>
