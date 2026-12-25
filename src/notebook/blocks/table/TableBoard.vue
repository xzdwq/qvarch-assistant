<script setup lang="ts">
/**
 * A table shown as a board (modelTypes): a lane per value of its choice column; a card per row — its first other
 * column as the title, the rest under it. A card dragged to another lane — its cell takes that value; «+» — a new
 * row there; a click — the row in the table.
 */
import { computed, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Markdown from '@renderer/components/Markdown.vue'
import { HIDDEN_ON_SCREEN } from '@shared/notebook/hiddenFields'
import { isHiddenColumn, type TableModel } from './model'
import { boardLanes, columnType, dateText, isChecked, optionTone, type ColumnType } from './modelTypes'

const props = defineProps<{ table: TableModel; by: number }>()
const emit = defineEmits<{ move: [row: number, value: string]; add: [value: string]; open: [row: number] }>()

const lanes = computed(() => boardLanes(props.table, props.by))
/** The card's title column: the first one that is not the board's. */
const titleCol = computed(() => (props.by === 0 ? 1 : 0))
/** A card's other cells, as they read. */
function facts(r: number): string {
  const row = props.table.rows[r]
  return props.table.head
    .map((h, c) => ({ h, c, v: (row[c] ?? '').trim() }))
    .filter((x) => x.c !== props.by && x.c !== titleCol.value && x.v)
    .map((x) => (isHiddenColumn(props.table, x.c) ? HIDDEN_ON_SCREEN : undefined) ?? FACT_TEXT[columnType(props.table, x.c)]?.(x.v, x.h) ?? x.v)
    .join(' · ')
}
/** A cell on a card, by its column's type (the rest — as typed). */
const FACT_TEXT: Partial<Record<ColumnType, (v: string, head: string) => string>> = {
  check: (v, head) => `${head}: ${isChecked(v) ? '✓' : '—'}`,
  date: (v) => dateText(v),
}

const DRAG_TYPE = 'application/x-qa-table-row'
const over = ref<string>()
function start(e: DragEvent, r: number): void {
  e.dataTransfer?.setData(DRAG_TYPE, String(r))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function enter(e: DragEvent, value: string): void {
  if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return
  e.preventDefault()
  over.value = value
}
function drop(e: DragEvent, value: string): void {
  over.value = undefined
  const r = Number(e.dataTransfer?.getData(DRAG_TYPE))
  if (!Number.isInteger(r) || !props.table.rows[r]) return
  e.preventDefault()
  if ((props.table.rows[r][props.by] ?? '').trim() !== value) emit('move', r, value)
}
</script>

<template>
  <div class="tw:flex tw:gap-8 tw:min-w-0 tw:mt-6 tw:overflow-x-auto tw:pb-4">
    <div
      v-for="l in lanes"
      :key="l.value"
      class="tw:flex tw:flex-col tw:flex-none tw:gap-6 tw:w-220 tw:max-h-520 tw:p-6 tw:rounded-r3 tw:bg-wash/4 tw:[&.over]:bg-accent/10 tw:[&.over]:outline tw:[&.over]:outline-accent-line"
      :class="{ over: over === l.value }"
      @dragover="enter($event, l.value)"
      @dragleave="over === l.value && (over = undefined)"
      @drop="drop($event, l.value)"
    >
      <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-22 tw:px-2 tw:whitespace-nowrap">
        <i v-if="l.value" class="tw:flex-none tw:w-8 tw:h-8 tw:rounded-full tw:[background:var(--c)]" :style="{ '--c': `var(--option-${optionTone(l.value, 8)})` }"></i>
        <span class="tw:min-w-0 tw:truncate tw:text-[12px]" :class="l.value ? 'tw:text-text tw:font-semibold' : 'tw:text-muted'">{{ l.value || 'Без значения' }}</span>
        <span class="tw:flex-none tw:text-muted tw:font-data tw:text-[11px]">{{ l.rows.length }}</span>
        <span class="tw:flex-1"></span>
        <button class="nb-edit tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Новая строка в этой колонке" @mousedown.prevent @click="emit('add', l.value)"><Icon name="plus" :size="12" /></button>
      </div>
      <div class="tw:flex tw:flex-col tw:gap-6 tw:min-h-30 tw:overflow-y-auto">
        <div v-for="r in l.rows" :key="r" draggable="true" class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0 tw:py-6 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-panel tw:cursor-grab tw:hover:border-accent-line" @dragstart="start($event, r)" @click="emit('open', r)">
          <span class="tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px]"><Markdown v-if="table.rows[r][titleCol]?.trim()" inline :text="isHiddenColumn(table, titleCol) ? HIDDEN_ON_SCREEN : table.rows[r][titleCol]" /><span v-else class="tw:text-muted">без названия</span></span>
          <span v-if="facts(r)" class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11px]">{{ facts(r) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
