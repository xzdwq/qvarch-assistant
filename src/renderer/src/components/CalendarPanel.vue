<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayKey } from '@shared/timeline'
import { todayKey } from '../lib/today'
import Icon from './Icon.vue'

/**
 * A month's calendar (the app's date pickers): the month with its arrows (the wheel — the month), six weeks from the
 * Monday before the 1st, the day chosen lit, today framed, «Сегодня» under it. A day clicked — `pick`.
 */
const props = defineProps<{ modelValue?: string }>()
const emit = defineEmits<{ pick: [day: string] }>()

const at = (d: string) => new Date(`${d}T12:00:00`)
const iso = (d: Date) => dayKey(d.getTime())
const month = ref((props.modelValue || todayKey.value).slice(0, 7))
const monthTitle = computed(() => {
  const s = at(`${month.value}-01`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')
  return s[0].toUpperCase() + s.slice(1)
})
const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
/** Six weeks from the Monday before the 1st. */
const cells = computed(() => {
  const first = at(`${month.value}-01`)
  const start = new Date(first)
  start.setDate(1 - ((first.getDay() + 6) % 7))
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const day = iso(d)
    return { day, n: d.getDate(), out: day.slice(0, 7) !== month.value, wk: d.getDay() === 0 || d.getDay() === 6 }
  })
})
function shiftMonth(dir: number): void {
  const d = at(`${month.value}-01`)
  d.setMonth(d.getMonth() + dir)
  month.value = iso(d).slice(0, 7)
}
function onWheel(e: WheelEvent): void {
  e.preventDefault()
  shiftMonth(e.deltaY > 0 ? 1 : -1)
}
</script>

<template>
  <div class="tw:select-none" @wheel="onWheel">
    <div class="dp-head tw:flex tw:items-center tw:justify-between tw:mb-6">
      <button class="tw:inline-flex tw:items-center tw:py-4 tw:px-6 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[12px] tw:cursor-default tw:hover:bg-hover tw:hover:text-text" title="Предыдущий месяц" @click="shiftMonth(-1)"><Icon name="chevronLeft" :size="13" /></button>
      <b class="tw:text-[12.5px] tw:font-semibold">{{ monthTitle }}</b>
      <button class="tw:inline-flex tw:items-center tw:py-4 tw:px-6 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[12px] tw:cursor-default tw:hover:bg-hover tw:hover:text-text" title="Следующий месяц" @click="shiftMonth(1)"><Icon name="chevronRight" :size="13" /></button>
    </div>
    <div class="dp-grid tw:grid tw:grid-cols-[repeat(7,32px)] tw:gap-2">
      <span v-for="w in WEEK" :key="w" class="dp-w tw:h-22 tw:leading-[22px] tw:text-center tw:text-dim tw:font-data tw:text-[10px] tw:uppercase">{{ w }}</span>
      <button
        v-for="c in cells"
        :key="c.day"
        class="dp-d tw:h-28 tw:p-0 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-text tw:font-data tw:text-[12px] tw:cursor-default tw:hover:not-[&.sel]:bg-hover tw:[&.wk]:not-[&.now]:not-[&.sel]:text-down-fg tw:[&.out]:opacity-35 tw:[&.now]:not-[&.sel]:border-accent tw:[&.now]:not-[&.sel]:text-accent-fg tw:[&.sel]:bg-accent tw:[&.sel]:border-accent tw:[&.sel]:text-on-accent tw:[&.sel]:font-bold tw:hover:enabled:not-[&.now]:not-[&.sel]:border-border-3"
        :class="{ out: c.out, wk: c.wk, now: c.day === todayKey, sel: c.day === modelValue }"
        @click="emit('pick', c.day)"
      >{{ c.n }}</button>
    </div>
    <div class="dp-foot tw:flex tw:justify-between tw:mt-6 tw:pt-6 tw:border-t tw:border-t-border">
      <button class="tw:inline-flex tw:items-center tw:py-4 tw:px-6 tw:border-0 tw:bg-transparent tw:text-muted tw:text-[12px] tw:cursor-default tw:hover:bg-hover tw:hover:text-text" @click="emit('pick', todayKey)">Сегодня</button>
      <slot name="foot" />
    </div>
  </div>
</template>
