<script setup lang="ts">
/**
 * The dictation in the window's header, seen in any section: a microphone that starts it; then it listening (its level,
 * the time, «Стоп»), the last words being read and — only if needed — the text that had no field to go to (to be copied)
 * or what went wrong. A press on it never takes the focus from the field dictated into.
 */
import { computed, ref, watch } from 'vue'
import { hotkeyLabel } from '@shared/voice/hotkey'
import { SPEECH_LANGUAGES } from '@shared/voice/speechModels'
import { fmtSec } from '../lib/recorder'
import { useDictation } from '../lib/useDictation'
import Icon from './Icon.vue'

/** `hotkey` — its key combination now ('' — none), for the hint. */
const props = defineProps<{ hotkey?: string }>()
const { state, level, sec, aim, press, close } = useDictation()
const startTitle = computed(() => `Диктовка туда, где стоит курсор${props.hotkey ? ` · ${hotkeyLabel(props.hotkey)}` : ''}`)
const LOOKS = {
  idle: { icon: 'mic', tone: '' },
  listening: { icon: 'mic', tone: 'tw:text-down-fg' },
  finishing: { icon: 'captions', tone: 'tw:text-accent-fg tw:animate-pulse' },
  held: { icon: 'captions', tone: 'tw:text-warn' },
  error: { icon: 'mic', tone: 'tw:text-down-fg' },
} as const
const look = computed(() => LOOKS[state.value.phase])
const listening = computed(() => state.value.phase === 'listening')
/** The words beside the icon ('' — the level and the time are shown). */
const words = computed(() => {
  const s = state.value
  if (s.phase === 'error') return s.error ?? 'Диктовка прервалась'
  if (s.phase === 'finishing') return 'Распознаётся…'
  return s.held
})
const title = computed(() => {
  const s = state.value
  if (s.error) return [s.error, s.held].filter(Boolean).join('\n')
  if (s.held) return `Текст не вставлен — ${s.field ? 'вернитесь в поле, где начали' : 'поля для него нет'}:\n${s.held}`
  return s.phase === 'listening' && !s.field ? 'Курсор не в поле ввода — текст останется здесь' : 'Диктовка · Esc — отменить'
})
/** The one language it hears here («auto» — not said). */
const language = computed(() => SPEECH_LANGUAGES.find((l) => l.id === state.value.language && l.id !== 'auto'))
const copied = ref(false)
watch(state, () => (copied.value = false))
async function copy(): Promise<void> {
  await navigator.clipboard.writeText(state.value.held)
  copied.value = true
}
const BTN = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <!-- (not reached by Tab: pressed from the keyboard, the caret would be on it) -->
  <button v-if="state.phase === 'idle'" type="button" tabindex="-1" class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" :title="startTitle" aria-label="Начать диктовку" @pointerenter="aim" @mousedown.prevent @click="press"><Icon name="mic" :size="15" /></button>
  <div v-else role="status" class="tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:max-w-280 tw:pl-8 tw:pr-3 tw:border tw:border-border-2 tw:rounded-full tw:bg-panel tw:text-[12px] tw:text-text tw:whitespace-nowrap" :title="title" @pointerenter="aim" @mousedown.prevent>
    <Icon :name="look.icon" :size="13" class="tw:flex-none" :class="look.tone" />
    <template v-if="listening">
      <span class="tw:flex-none tw:w-44 tw:h-4 tw:rounded-full tw:bg-text/12 tw:overflow-hidden"><span class="tw:block tw:h-full tw:bg-down tw:transition-[width]" :style="{ width: `${Math.round(level * 100)}%` }"></span></span>
      <b class="tw:flex-none tw:font-data tw:font-medium tw:tabular-nums">{{ fmtSec(sec) }}</b>
      <span v-if="language" class="tw:flex-none tw:font-data tw:text-[10.5px] tw:text-muted tw:uppercase" :title="`Язык для этого места: ${language.label.toLowerCase()} — Настройки → «Голос»`">{{ language.id }}</span>
    </template>
    <span v-if="words" class="tw:min-w-0 tw:truncate" :class="{ 'tw:text-muted': listening }">{{ words }}</span>
    <button v-if="listening" type="button" :class="BTN" title="Закончить диктовку" aria-label="Закончить диктовку" @click="press"><Icon name="stop" :size="12" /></button>
    <template v-else>
      <button v-if="state.held && state.phase !== 'finishing'" type="button" :class="BTN" title="Копировать" aria-label="Копировать" @click="copy"><Icon :name="copied ? 'check' : 'copy'" :size="12" /></button>
      <button type="button" :class="BTN" :title="state.phase === 'finishing' ? 'Отменить' : 'Закрыть'" :aria-label="state.phase === 'finishing' ? 'Отменить' : 'Закрыть'" @click="close"><Icon name="x" :size="12" /></button>
    </template>
  </div>
</template>
