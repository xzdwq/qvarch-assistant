<script setup lang="ts">
import { ref } from 'vue'
import { parseOffset } from '@shared/offset'
import { formatDuration, MINUTE } from '@shared/timeline'
import { FORM_UI } from './formUi'

/** A duration in minutes, typed as the app's others: «90», «1:30», «1ч 30м»; ↑ ↓ — five minutes. */
const STEP = 5
const value = defineModel<number | null>({ required: true })
const shown = (min: number | null) => (min === null ? '' : formatDuration(min * MINUTE))
const text = ref(shown(value.value))
/** (what is not a duration is 0 — too short, the form says so) */
const typed = () => (value.value = text.value.trim() ? (parseOffset(text.value) ?? 0) : null)
function step(dir: 1 | -1): void {
  const now = value.value ?? 0
  value.value = Math.max(STEP, dir > 0 ? Math.floor(now / STEP) * STEP + STEP : Math.ceil(now / STEP) * STEP - STEP)
  text.value = shown(value.value)
}
</script>

<template>
  <input v-model="text" :class="FORM_UI.field" class="tw:w-120! tw:font-data" title="90, 1:30 или 1ч 30м · ↑ ↓ — по 5 минут" spellcheck="false" @input="typed" @blur="value && (text = shown(value))" @keydown.up.prevent="step(1)" @keydown.down.prevent="step(-1)" />
</template>
