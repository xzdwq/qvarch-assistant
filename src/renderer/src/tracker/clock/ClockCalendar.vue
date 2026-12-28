<script setup lang="ts">
import { computed, ref } from 'vue'
import { capFirst, dayKey, fmtDay, weekdayOf } from '@shared/tracker/calendarDays'
import { weekDays, WEEKS_SHOWN } from '@shared/tracker/monthScroll'
import ContextMenu from '../../components/ContextMenu.vue'
import Icon from '../../components/Icon.vue'
import type { MenuItem } from '../../components/MenuButton.vue'
import { openDailyNote } from '../../lib/dailyNote'
import { todayKey } from '../../lib/today'
import { openDay } from '../../lib/views'
import { useMeetingDays } from './useMeetingDays'
import { useMonthScroll } from './useMonthScroll'

/**
 * The status line clock's calendar: weeks scrolled endlessly by the wheel (as the Windows 11 one), a mark a meeting
 * under each day, the days off (the settings' schedule) in red; a day's right click — where to go with it.
 */
const props = defineProps<{ workDays?: number[] }>()
const emit = defineEmits<{ close: [] }>()

const ROW_PX = 40
const { first, weeks, shiftPx, month, todayMonth, onWheel, stepMonth, goToday } = useMonthScroll(ROW_PX)
const dots = useMeetingDays(first)

const title = computed(() => capFirst(fmtDay(`${month.value}-01`, { month: 'long', year: 'numeric' }).replace(' г.', '')))
/** (the settings not read yet — no day is off) */
const isOff = (weekday: number) => !!props.workDays && !props.workDays.includes(weekday)
const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((label, i) => ({ label, weekday: (i + 1) % 7 }))
const rows = computed(() =>
  weeks.value.map((week) => ({
    week,
    days: weekDays(week).map((n) => {
      const day = dayKey(n)
      return { day, n: +day.slice(8), out: day.slice(0, 7) !== month.value, off: isOff(weekdayOf(n)), dots: dots.value.get(day) ?? 0 }
    }),
  })),
)

const selected = ref<string>()
const menu = ref<{ x: number; y: number; day: string }>()
function openMenu(e: MouseEvent, day: string): void {
  selected.value = day
  menu.value = { x: e.clientX, y: e.clientY, day }
}
function wheel(e: WheelEvent): void {
  menu.value = undefined
  onWheel(e)
}
function menuItems(day: string): MenuItem[] {
  const go = (run: () => void) => () => {
    emit('close')
    run()
  }
  return [
    { label: 'Моя работа', icon: 'checkSquare', title: 'Открыть этот день в «Моей работе»', run: go(() => openDay(day)) },
    { label: 'Заметка дня', icon: 'notebook', title: 'Открыть заметку дня в блокноте (первый раз — создастся)', run: go(() => void openDailyNote(day).catch((e: Error) => window.alert(e.message))) },
  ]
}
const HEAD_BTN = 'tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:cursor-default tw:hover:enabled:bg-hover tw:hover:enabled:text-text tw:disabled:opacity-35'
</script>

<template>
  <div class="tw:select-none" @wheel="wheel">
    <div class="tw:flex tw:items-center tw:gap-2 tw:mb-4">
      <b class="cc-title tw:flex-1 tw:min-w-0 tw:truncate tw:pl-8 tw:text-[13px] tw:font-semibold">{{ title }}</b>
      <button :class="HEAD_BTN" :disabled="todayMonth" title="К сегодняшнему дню" aria-label="К сегодняшнему дню" @click="goToday"><Icon name="calToday" :size="14" /></button>
      <button :class="HEAD_BTN" title="Предыдущий месяц" aria-label="Предыдущий месяц" @click="stepMonth(-1)"><Icon name="arrowUp" :size="14" /></button>
      <button :class="HEAD_BTN" title="Следующий месяц" aria-label="Следующий месяц" @click="stepMonth(1)"><Icon name="arrowDown" :size="14" /></button>
    </div>
    <div class="tw:grid tw:grid-cols-7 tw:h-24 tw:leading-24 tw:text-center tw:font-data tw:text-[10px] tw:uppercase tw:text-dim">
      <span v-for="w in WEEK" :key="w.label" :class="{ 'tw:text-down-fg': isOff(w.weekday) }">{{ w.label }}</span>
    </div>
    <div class="tw:overflow-clip" :style="{ height: `${WEEKS_SHOWN * ROW_PX}px` }">
      <div :style="{ transform: `translateY(${shiftPx}px)` }">
        <div v-for="r in rows" :key="r.week" class="tw:grid tw:grid-cols-7" :style="{ height: `${ROW_PX}px` }">
          <button
            v-for="d in r.days"
            :key="d.day"
            :data-day="d.day"
            class="cc-day tw:group/day tw:relative tw:m-1 tw:p-0 tw:pb-6 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-text tw:font-data tw:text-[12.5px] tw:cursor-default tw:hover:not-[&.now]:bg-hover tw:[&.off]:not-[&.now]:text-down-fg tw:[&.out]:not-[&.now]:opacity-40 tw:[&.sel]:border-accent tw:[&.now]:bg-accent tw:[&.now]:text-on-accent tw:[&.now]:font-bold"
            :class="{ out: d.out, off: d.off, now: d.day === todayKey, sel: d.day === selected }"
            :title="fmtDay(d.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })"
            @click="selected = d.day"
            @contextmenu.prevent="openMenu($event, d.day)"
          >
            {{ d.n }}
            <span v-if="d.dots" class="tw:absolute tw:inset-x-0 tw:bottom-4 tw:flex tw:justify-center tw:gap-3">
              <i v-for="i in d.dots" :key="i" class="cc-dot tw:w-4 tw:h-4 tw:rounded-[50%] tw:bg-accent tw:group-[.now]/day:bg-current"></i>
            </span>
          </button>
        </div>
      </div>
    </div>
    <ContextMenu v-if="menu" :x="menu.x" :y="menu.y" :items="menuItems(menu.day)" @close="menu = undefined" />
  </div>
</template>
