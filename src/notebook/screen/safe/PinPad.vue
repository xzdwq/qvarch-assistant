<script setup lang="ts">
/** The PIN typed: by the keyboard (the pad has the focus) or by the mouse on its digits; the last digit sends it. */
import { nextTick, onMounted, ref } from 'vue'
import { PIN_LENGTH } from '@shared/safe/safe'
import Icon from '@renderer/components/Icon.vue'

/** `check` — the PIN tried: thrown — why it is not taken; `hint` — whose PIN it is. */
const props = defineProps<{ hint: string; check: (pin: string) => Promise<void> }>()
const code = ref('')
const error = ref('')
const busy = ref(false)
const el = ref<HTMLElement>()
const focus = () => el.value?.focus({ preventScroll: true })
onMounted(focus)
defineExpose({ focus })

async function add(digit: string): Promise<void> {
  if (busy.value || code.value.length >= PIN_LENGTH) return
  error.value = ''
  code.value += digit
  if (code.value.length < PIN_LENGTH) return
  busy.value = true
  try {
    await props.check(code.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    code.value = ''
    busy.value = false
    void nextTick(focus)
  }
}
const back = () => void (busy.value || (code.value = code.value.slice(0, -1)))
function onKey(e: KeyboardEvent): void {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  if (/^\d$/.test(e.key)) void add(e.key)
  else if (e.key === 'Backspace') back()
  else if (e.key === 'Escape') code.value = ''
  else return
  e.preventDefault()
  e.stopPropagation()
}
const KEY = 'tw:inline-flex tw:items-center tw:justify-center tw:w-56 tw:h-44 tw:p-0 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:text-text-hi tw:font-data tw:text-[18px] tw:hover:enabled:bg-hover tw:disabled:opacity-50'
</script>

<template>
  <div ref="el" tabindex="0" class="tw:flex tw:flex-col tw:items-center tw:gap-14 tw:outline-none" @keydown="onKey">
    <div class="tw:flex tw:gap-12" :title="`Набрано ${code.length} из ${PIN_LENGTH}`">
      <span v-for="i in PIN_LENGTH" :key="i" class="tw:w-12 tw:h-12 tw:rounded-full tw:border tw:border-warn" :class="{ 'tw:bg-warn': i <= code.length }"></span>
    </div>
    <p class="tw:m-0 tw:h-18 tw:text-[12.5px] tw:whitespace-nowrap" :class="error ? 'tw:text-down-fg' : 'tw:text-muted'">{{ error || (busy ? 'Проверяется…' : hint) }}</p>
    <!-- (a press keeps the focus on the pad: the keyboard goes on working) -->
    <div class="tw:grid tw:grid-cols-3 tw:gap-8" @mousedown.prevent>
      <button v-for="d in 9" :key="d" type="button" tabindex="-1" :class="KEY" :disabled="busy" @click="add(String(d))">{{ d }}</button>
      <span></span>
      <button type="button" tabindex="-1" :class="KEY" :disabled="busy" @click="add('0')">0</button>
      <button type="button" tabindex="-1" :class="KEY" :disabled="busy || !code" title="Стереть (Backspace)" @click="back"><Icon name="arrowLeft" :size="18" /></button>
    </div>
  </div>
</template>
