<script setup lang="ts">
/**
 * A collection as a board: a column per value of one property (the notes with none — last); a card dragged into
 * another column — the note gets that value; «+» in a column — a new note with it.
 */
import { ref } from 'vue'
import { propText } from '@shared/notebook/noteProps'
import { propLabel } from '@shared/notebook/listItems'
import { fieldOf, type QueryNote } from '@shared/notebook/noteQuery'
import Icon from '@renderer/components/Icon.vue'

const props = defineProps<{ lanes: Array<{ value: string; notes: QueryNote[] }>; group: string; columns: string[] }>()
const emit = defineEmits<{ move: [path: string, value: string]; add: [value: string]; open: [path: string] }>()

const DRAG_TYPE = 'application/x-qa-note-card'
const over = ref<string>()
function start(e: DragEvent, n: QueryNote): void {
  e.dataTransfer?.setData(DRAG_TYPE, n.path)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function enter(e: DragEvent, value: string): void {
  if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return
  e.preventDefault()
  over.value = value
}
function drop(e: DragEvent, value: string): void {
  over.value = undefined
  const path = e.dataTransfer?.getData(DRAG_TYPE)
  if (!path) return
  e.preventDefault()
  const from = props.lanes.find((l) => l.notes.some((n) => n.path === path))
  if (from?.value !== value) emit('move', path, value)
}
/** A card's other values (not the board's property). */
const facts = (n: QueryNote) =>
  props.columns
    .filter((k) => k !== props.group)
    .map((k) => fieldOf(n, k))
    .filter((v) => v !== undefined && propText(v) !== '')
    .map((v) => propLabel(v!))
    .join(' · ')
</script>

<template>
  <div class="tw:flex tw:gap-8 tw:min-w-0 tw:overflow-x-auto tw:pb-4">
    <div
      v-for="l in lanes"
      :key="l.value"
      class="tw:flex tw:flex-col tw:flex-none tw:gap-6 tw:w-220 tw:max-h-[var(--out-h,520px)] tw:p-6 tw:rounded-r3 tw:bg-wash/4 tw:[&.over]:bg-accent/10 tw:[&.over]:outline tw:[&.over]:outline-accent-line"
      :class="{ over: over === l.value }"
      @dragover="enter($event, l.value)"
      @dragleave="over === l.value && (over = undefined)"
      @drop="drop($event, l.value)"
    >
      <div class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-22 tw:px-2 tw:whitespace-nowrap">
        <span class="tw:min-w-0 tw:truncate tw:text-text tw:text-[12px] tw:font-semibold" :class="{ 'tw:text-muted tw:font-normal': !l.value }">{{ l.value || 'Без значения' }}</span>
        <span class="tw:flex-none tw:text-muted tw:font-data tw:text-[11px]">{{ l.notes.length }}</span>
        <span class="tw:flex-1"></span>
        <button class="nb-edit tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" :title="`Новая заметка: ${group} = ${l.value || 'пусто'}`" @mousedown.prevent @click="emit('add', l.value)"><Icon name="plus" :size="12" /></button>
      </div>
      <div class="tw:flex tw:flex-col tw:gap-6 tw:min-h-30 tw:overflow-y-auto">
        <a
          v-for="n in l.notes"
          :key="n.path"
          draggable="true"
          class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0 tw:py-6 tw:px-8 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-panel tw:cursor-grab tw:hover:border-accent-line"
          :title="n.path"
          @dragstart="start($event, n)"
          @click="emit('open', n.path)"
        >
          <span class="tw:min-w-0 tw:truncate tw:text-text tw:text-[12.5px]">{{ n.name }}</span>
          <span v-if="facts(n)" class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11px]">{{ facts(n) }}</span>
        </a>
      </div>
    </div>
  </div>
</template>
