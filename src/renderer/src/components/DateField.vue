<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { DEFAULT_DATE_FORMAT, formatDate, parseDateAny, searchFormats, type DateValue } from '@shared/dateFormat'
import { dateFormatsOffered } from '../lib/dateFormats'
import Icon from './Icon.vue'
import DateTimePop from './DateTimePop.vue'

/**
 * A date typed or picked: the field shows it as `dd.MM.yyyy` (with its time, if any) and takes any known format
 * typed; the calendar on its right — picked there (its button's second click closes it). The value is kept as
 * `YYYY-MM-DD` / `YYYY-MM-DD HH:mm` (sorted and compared as text).
 */
const props = defineProps<{ modelValue: string; placeholder?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()

/** The stored text as a date (none — empty or not a date). */
const valueOf = (s: string): DateValue | undefined => {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?$/.exec(s.trim())
  return m ? { day: m[1], ...(m[2] ? { time: m[2] } : {}) } : undefined
}
const stored = (v: DateValue) => (v.time ? `${v.day} ${v.time}` : v.day)
const shown = (s: string) => {
  const v = valueOf(s)
  return v ? formatDate(v, v.time ? `${DEFAULT_DATE_FORMAT} HH:mm` : DEFAULT_DATE_FORMAT) : s
}
const draft = ref(shown(props.modelValue))
watch(
  () => props.modelValue,
  (v) => (draft.value = shown(v)),
)
const value = computed(() => valueOf(props.modelValue))
function commit(): void {
  const t = draft.value.trim()
  const got = t ? parseDateAny(t, searchFormats(['yyyy-MM-dd', ...dateFormatsOffered.value])) : undefined
  const next = !t ? '' : got ? stored(got.value) : t
  if (next !== props.modelValue) emit('update:modelValue', next)
  else draft.value = shown(props.modelValue)
}
const btn = ref<HTMLElement>()
const open = ref(false)
</script>

<template>
  <span class="tw:inline-flex tw:items-center tw:min-w-0 tw:w-full tw:h-24 tw:border tw:border-transparent tw:rounded-r2 tw:hover:bg-hover tw:focus-within:border-accent-line tw:focus-within:bg-field">
    <input v-model="draft" class="tw:flex-1 tw:min-w-0 tw:h-full tw:px-6 tw:border-0 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:outline-none" :placeholder="placeholder ?? 'дд.мм.гггг'" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.stop="((draft = shown(modelValue)), ($event.target as HTMLElement).blur())" @blur="commit" />
    <button ref="btn" type="button" class="nb-edit tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-22 tw:h-22 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg tw:[&.on]:text-accent-fg" :class="{ on: open }" title="Выбрать в календаре" @mousedown.prevent @click="open = !open"><Icon name="calendar" :size="13" /></button>
    <DateTimePop v-model:open="open" :anchor="btn" :value="value" @apply="(v) => emit('update:modelValue', stored(v))" />
  </span>
</template>
