<script setup lang="ts">
import { ref } from 'vue'
import { clockOf } from '@shared/extensions/extForm'
import { atTime, dayKey, formatHM, MINUTE } from '@shared/timeline'
import { FORM_UI } from './formUi'

/** A time of a day: «9», «9:30», «9.30», «930»; ↑ ↓ — five minutes. What is no time stays as typed — the form says so. */
const STEP = 5 * MINUTE
const value = defineModel<string>({ required: true })
const text = ref(value.value)
const typed = () => (value.value = clockOf(text.value) ?? text.value.trim())
function step(dir: 1 | -1): void {
  const now = clockOf(value.value)
  if (now) text.value = value.value = formatHM(atTime(dayKey(Date.now()), now) + dir * STEP)
}
</script>

<template>
  <input v-model="text" :class="FORM_UI.field" class="tw:w-120! tw:font-data" title="9, 9:30 или 930 · ↑ ↓ — по 5 минут" spellcheck="false" @input="typed" @blur="text = value" @keydown.up.prevent="step(1)" @keydown.down.prevent="step(-1)" />
</template>
