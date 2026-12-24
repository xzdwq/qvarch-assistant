<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatDate, hasTime, isDateFormat, withTime, type DateValue } from '@shared/dateFormat'
import { todayKey } from '../lib/today'
import { dateFormatsOffered } from '../lib/dateFormats'
import Popover from './Popover.vue'
import CalendarPanel from './CalendarPanel.vue'

/**
 * A date picked (the notes' dates: in the text, in a table, in the properties): the calendar, a time if wanted,
 * and — where the text says the date its own way — its format (the presets with today written by each, or one's own:
 * dd, MM, MMMM, yyyy, HH, mm). A day clicked — taken (with no time — closed); the time and the format — taken as set.
 * Opened and closed by its button (the button's click toggles it: the popover does not close on its anchor).
 */
const props = defineProps<{ anchor?: HTMLElement; value?: DateValue; format?: string; /** the format may be changed */ formats?: boolean }>()
const emit = defineEmits<{ apply: [value: DateValue, format: string] }>()
const open = defineModel<boolean>('open', { required: true })

const timeOn = ref(false)
const time = ref('')
const fmt = ref('')
const custom = ref('')
watch(
  open,
  (o) => {
    if (!o) return
    timeOn.value = !!props.value?.time || (!!props.format && hasTime(props.format))
    time.value = props.value?.time ?? nowTime()
    fmt.value = withTime(props.format ?? 'dd.MM.yyyy', false)
    custom.value = ''
  },
  { immediate: true },
)
function nowTime(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const day = computed(() => props.value?.day ?? todayKey.value)
const okTime = computed(() => /^([01]\d|2[0-3]):[0-5]\d$/.test(time.value))
const current = (d = day.value): DateValue => ({ day: d, ...(timeOn.value && okTime.value ? { time: time.value } : {}) })
const fullFmt = () => withTime(fmt.value, timeOn.value && okTime.value)

function pickDay(d: string): void {
  emit('apply', current(d), fullFmt())
  if (!timeOn.value) open.value = false
}
function setTime(on: boolean): void {
  timeOn.value = on
  emit('apply', current(), fullFmt())
}
function commitTime(): void {
  if (okTime.value) emit('apply', current(), fullFmt())
}
function setFormat(f: string): void {
  if (!isDateFormat(f)) return
  fmt.value = withTime(f, false)
  emit('apply', current(), fullFmt())
}
const sample = (f: string) => formatDate(current(), withTime(f, timeOn.value && okTime.value))
const customOk = computed(() => !!custom.value.trim() && isDateFormat(custom.value.trim()))
</script>

<template>
  <Popover v-model:open="open" :anchor="anchor" :width="formats ? 270 : 252" align-left :chrome="0" max-height="none" class="tw:fixed tw:z-5000 tw:p-8 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]" @mousedown.prevent>
    <CalendarPanel :model-value="value?.day" @pick="pickDay" />
    <div class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:mt-6">
      <label class="tw:inline-flex tw:items-center tw:gap-6 tw:text-text-2 tw:cursor-pointer"><input type="checkbox" :checked="timeOn" @change="setTime(($event.target as HTMLInputElement).checked)" />Время</label>
      <input v-if="timeOn" v-model="time" class="tw:w-64 tw:h-24 tw:px-6 tw:border tw:border-line-control tw:rounded-r2 tw:bg-field tw:font-data tw:text-[12px] tw:text-text tw:outline-none tw:focus:border-accent-line tw:[&.bad]:border-down/60" :class="{ bad: !okTime }" placeholder="ЧЧ:ММ" @mousedown.stop @keydown.enter.prevent="commitTime" @blur="commitTime" />
    </div>
    <template v-if="formats">
      <div class="tw:mt-6 tw:pt-6 tw:border-t tw:border-t-border tw:text-muted tw:text-[11px]">Формат</div>
      <div class="tw:flex tw:flex-col tw:mt-2">
        <button v-for="f in dateFormatsOffered" :key="f" type="button" class="tw:flex tw:items-center tw:gap-8 tw:h-26 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:hover:bg-hover tw:[&.on]:text-accent-fg tw:[&.on]:bg-accent/12" :class="{ on: fmt === f }" :title="f" @click="setFormat(f)">
          <span class="tw:min-w-0 tw:truncate">{{ sample(f) }}</span><span class="tw:flex-1"></span><span class="tw:flex-none tw:font-data tw:text-[10.5px] tw:text-dim">{{ f }}</span>
        </button>
      </div>
      <div class="tw:flex tw:items-center tw:gap-6 tw:mt-4">
        <input v-model="custom" class="tw:flex-1 tw:min-w-0 tw:h-24 tw:px-6 tw:border tw:border-line-control tw:rounded-r2 tw:bg-field tw:font-data tw:text-[12px] tw:text-text tw:outline-none tw:focus:border-accent-line" placeholder="свой: dd MMMM yyyy" title="dd, d — день; MM, M, MMMM — месяц; yyyy, yy — год; dddd — день недели; HH:mm — время" @mousedown.stop @keydown.enter.prevent="customOk && setFormat(custom.trim())" />
        <button type="button" class="tw:h-24 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-accent/18 tw:text-accent-fg tw:text-[12px] tw:disabled:opacity-40" :disabled="!customOk" @click="setFormat(custom.trim())">OK</button>
      </div>
      <div v-if="customOk" class="tw:mt-2 tw:px-2 tw:text-muted tw:text-[11px] tw:truncate">{{ sample(custom.trim()) }}</div>
    </template>
  </Popover>
</template>
