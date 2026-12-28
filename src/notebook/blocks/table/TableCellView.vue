<script setup lang="ts">
/**
 * A table cell's text shown as its column's type asks (modelTypes): a choice — a coloured chip, a box — ticked
 * with a click (no typing), progress — a bar, a date — as dates are read with the calendar on its right (picked
 * there; typed — as any cell), a note — its link; the rest — Markdown.
 */
import { computed, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import DateTimePop from '@renderer/components/DateTimePop.vue'
import { findDates, formatDate, type DateValue } from '@shared/dateFormat'
import { chooseDateFormat, dateFormatsKnown } from '@renderer/lib/dateFormats'
import { dateCell, dateCellText, dateText, isChecked, noteCellMd, optionTone, progressOf, type ColumnType } from './modelTypes'

const props = defineProps<{ type: ColumnType; text: string }>()
const emit = defineEmits<{ toggle: []; set: [text: string] }>()
const TONES = 8
/** How each type is drawn. */
const LOOKS: Record<ColumnType, 'markdown' | 'chip' | 'check' | 'progress' | 'date' | 'note' | 'stamp'> = {
  text: 'markdown',
  number: 'markdown',
  select: 'chip',
  date: 'date',
  check: 'check',
  progress: 'progress',
  note: 'note',
  created: 'stamp',
  updated: 'stamp',
}
const look = () => LOOKS[props.type]
const calBtn = ref<HTMLElement>()
const calOpen = ref(false)

// ---------- the dates written in a text cell: a calendar by each (the date, its time, its format — as in the text) ----------
const textDates = computed(() => (look() === 'markdown' && /\d/.test(props.text) ? findDates(props.text, dateFormatsKnown.value) : []))
/** The date whose calendar is open (its index; its button the anchor). */
const datePick = ref<{ i: number; anchor: HTMLElement }>()
const datePickOpen = computed({
  get: () => !!datePick.value,
  set: (on) => void (on || (datePick.value = undefined)),
})
function toggleDate(i: number, e: MouseEvent): void {
  datePick.value = datePick.value?.i === i ? undefined : { i, anchor: e.currentTarget as HTMLElement }
}
/** The date rewritten in place (the format chosen is the one «Дата» writes next). */
function applyDate(v: DateValue, fmt: string): void {
  const d = datePick.value && textDates.value[datePick.value.i]
  if (!d) return
  chooseDateFormat(fmt)
  emit('set', props.text.slice(0, d.at) + formatDate(v, fmt) + props.text.slice(d.at + d.len))
}
</script>

<template>
  <input v-if="look() === 'check'" type="checkbox" class="tw:align-[-2px] tw:cursor-pointer" :checked="isChecked(text)" @pointerdown.stop @click.stop="emit('toggle')" />
  <span v-else-if="look() === 'date'" class="tw:inline-flex tw:items-center tw:gap-4 tw:w-full tw:min-w-0 tw:align-middle">
    <span class="tw:flex-1 tw:min-w-0 tw:truncate">{{ text.trim() ? dateText(text) : ' ' }}</span>
    <button ref="calBtn" type="button" class="nb-edit tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-accent-fg tw:[&.on]:text-accent-fg" :class="{ on: calOpen }" title="Выбрать в календаре" @pointerdown.stop @mousedown.prevent @click.stop="calOpen = !calOpen"><Icon name="calendar" :size="12" /></button>
    <DateTimePop v-model:open="calOpen" :anchor="calBtn" :value="dateCell(text)" @apply="(v) => emit('set', dateCellText(v))" />
  </span>
  <template v-else-if="!text.trim()">&nbsp;</template>
  <span v-else-if="look() === 'stamp'" class="tw:text-muted tw:tabular-nums tw:cursor-default" title="Заполняется само">{{ dateText(text) }}</span>
  <span v-else-if="look() === 'chip'" class="tw:inline-block tw:max-w-full tw:px-7 tw:rounded-[9px] tw:truncate tw:align-middle tw:text-[0.92em] tw:leading-[1.6] tw:[background:color-mix(in_srgb,var(--c)_22%,transparent)] tw:[color:color-mix(in_srgb,var(--c)_70%,var(--text))]" :style="{ '--c': `var(--option-${optionTone(text, TONES)})` }">{{ text }}</span>
  <span v-else-if="look() === 'progress' && progressOf(text) !== undefined" class="tw:inline-flex tw:items-center tw:gap-6 tw:w-full tw:min-w-60 tw:align-middle" :title="`${Math.round(progressOf(text)!)}%`">
    <span class="tw:relative tw:flex-1 tw:h-6 tw:rounded-full tw:bg-wash/8 tw:overflow-hidden"><span class="tw:absolute tw:inset-y-0 tw:left-0 tw:rounded-full tw:bg-accent" :style="{ width: `${progressOf(text)}%` }"></span></span>
    <span class="tw:flex-none tw:font-data tw:text-[0.85em] tw:text-muted">{{ Math.round(progressOf(text)!) }}%</span>
  </span>
  <Markdown v-else-if="look() === 'note'" inline :text="noteCellMd(text)" />
  <template v-else>
    <Markdown inline :text="text" />
    <button v-for="(d, i) in textDates" :key="`${i}:${d.at}`" type="button" class="nb-edit tw:inline-flex tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:ml-2 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:align-[-3px] tw:hover:text-accent-fg tw:[&.on]:text-accent-fg" :class="{ on: datePick?.i === i }" :title="`${text.slice(d.at, d.at + d.len)} — выбрать дату, время и формат`" @pointerdown.stop @mousedown.prevent @click.stop="toggleDate(i, $event)"><Icon name="calendar" :size="12" /></button>
    <DateTimePop v-if="datePick && textDates[datePick.i]" v-model:open="datePickOpen" :anchor="datePick.anchor" :value="textDates[datePick.i].value" :format="textDates[datePick.i].fmt" formats @apply="applyDate" />
  </template>
</template>
