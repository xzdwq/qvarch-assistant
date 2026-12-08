<script setup lang="ts">
import { computed, ref } from 'vue'
import { shiftDay } from '@shared/timeline'
import { todayKey } from '../lib/today'
import Icon from './Icon.vue'
import Popover from './Popover.vue'
import CalendarPanel from './CalendarPanel.vue'

/**
 * The one date field of the app: a click opens the month calendar, a second click closes it; the wheel over
 * the field moves the day (over the calendar — the month). Today is lit; any other day gets a button back to
 * today.
 */
const props = defineProps<{
  modelValue: string
  /** Day, month and year as separate parts: the wheel over each changes that part (the year is always shown). */
  parts?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [day: string] }>()

const open = ref(false)
/** The field: the calendar opens under it (a press outside — the field's own click toggles — or Esc closes it). */
const root = ref<HTMLElement>()

const isToday = computed(() => props.modelValue === todayKey.value)
const at = (d: string) => new Date(`${d}T12:00:00`)
/** «Пт, 16 октября» (the year only when it is not this one). */
function longDate(d: string): string {
  const s = at(d).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', ...(d.slice(0, 4) !== todayKey.value.slice(0, 4) ? { year: 'numeric' } : {}) })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const text = computed(() => (props.modelValue ? longDate(props.modelValue) : 'Без даты'))

/** The parts: «Ср, » + «21» + «октября» + «2026» — each its own wheel. */
const segs = computed(() => {
  const d = at(props.modelValue || todayKey.value)
  const wd = d.toLocaleDateString('ru-RU', { weekday: 'short' })
  const dm = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).split(' ')
  return { wd: wd.charAt(0).toUpperCase() + wd.slice(1), d: dm[0], m: dm.slice(1).join(' '), y: String(d.getFullYear()) }
})
/** The same day N months / years away (the 31st becomes the month's last day). */
function shiftPart(day: string, part: 'm' | 'y', n: number): string {
  const [y, m, dd] = day.split('-').map(Number)
  const ny = part === 'y' ? y + n : y + Math.floor((m - 1 + n) / 12)
  const nm = part === 'y' ? m : ((((m - 1 + n) % 12) + 12) % 12) + 1
  const last = new Date(ny, nm, 0).getDate()
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`
}
function set(d: string): void {
  if (d !== props.modelValue) emit('update:modelValue', d)
}
function pick(d: string): void {
  set(d)
  open.value = false
}
/** The wheel over the field: down / right — the next day. */
function onWheel(e: WheelEvent): void {
  e.preventDefault()
  // up — the next day, down — the previous one (like the times)
  const dir = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) < 0 ? 1 : -1
  const cur = props.modelValue || todayKey.value
  const part = props.parts ? (e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p : undefined
  set(part === 'm' || part === 'y' ? shiftPart(cur, part, dir) : shiftDay(cur, dir))
}

</script>

<template>
  <span ref="root" class="dp tw:group/dp tw:[-webkit-app-region:no-drag] tw:inline-flex tw:items-center tw:flex-none tw:h-28 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:whitespace-nowrap tw:[&.today]:border-accent-line" :class="{ today: isToday, empty: !modelValue }" @wheel="onWheel">
    <button class="dpb tw:inline-flex tw:items-center tw:gap-6 tw:h-full tw:py-0 tw:px-8 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-text tw:text-[12.5px] tw:cursor-default tw:hover:bg-hover tw:[&.on]:not-hover:bg-accent-soft" :class="{ on: open }" :title="parts ? 'Выбрать дату · колесо над днём, месяцем или годом меняет его' : 'Выбрать дату · колесо — день'" @click="open = !open">
      <Icon class="tw:text-muted tw:group-[.today]/dp:text-accent-fg" name="calendar" :size="13" /><span v-if="parts && modelValue" class="parts tw:font-data tw:text-[12px] tw:group-[.today]/dp:not-group-[.empty]/dp:text-accent-fg tw:group-[.empty]/dp:text-muted"
        ><i class="tw:not-italic" data-p="d">{{ segs.wd }},&nbsp;</i><i data-p="d" class="seg tw:not-italic tw:py-1 tw:px-2 tw:rounded-[3px] tw:hover:bg-accent-soft tw:hover:text-accent-fg">{{ segs.d }}</i>&nbsp;<i data-p="m" class="seg tw:not-italic tw:py-1 tw:px-2 tw:rounded-[3px] tw:hover:bg-accent-soft tw:hover:text-accent-fg">{{ segs.m }}</i>&nbsp;<i data-p="y" class="seg tw:not-italic tw:py-1 tw:px-2 tw:rounded-[3px] tw:hover:bg-accent-soft tw:hover:text-accent-fg">{{ segs.y }}</i></span
      ><span class="tw:font-data tw:text-[12px] tw:group-[.today]/dp:not-group-[.empty]/dp:text-accent-fg tw:group-[.empty]/dp:text-muted" v-else>{{ text }}</span>
    </button>
    <button v-if="modelValue && !isToday" class="dpi tw:inline-flex tw:items-center tw:gap-6 tw:h-full tw:border-0 tw:rounded-none tw:bg-transparent tw:text-[12.5px] tw:cursor-default tw:hover:bg-hover tw:w-26 tw:justify-center tw:p-0! tw:[&&]:border-l! tw:[&&]:border-l-border! tw:text-muted! tw:hover:text-accent-fg!" title="Сегодня" @click="set(todayKey)"><Icon name="calToday" :size="13" /></button>  </span>
  <Popover v-model:open="open" :anchor="root" :width="252" align-left :chrome="0" max-height="none" class="dp-pop tw:p-8 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
    <CalendarPanel :model-value="modelValue" @pick="pick" />
  </Popover>
</template>
