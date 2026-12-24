<script setup lang="ts">
import Popover from './Popover.vue'

/** A table's cut cell shown whole: a small window beside the cell, its text selectable (Ctrl+A — all of it, Ctrl+C). */
const props = defineProps<{ anchor?: HTMLElement; text: string }>()
const open = defineModel<boolean>('open', { required: true })

/** The window's width bounds, px; a letter's width of its font and its own paddings — to fit a short text. */
const WIDTH = { min: 200, max: 560, letter: 7.4, chrome: 30 } as const
/** Lines looked at for the width (a long text takes the widest anyway). */
const FIT_LINES = 200
function width(cell: HTMLElement): number {
  const longest = Math.max(...props.text.split('\n', FIT_LINES).map((l) => l.length))
  return Math.min(WIDTH.max, Math.max(WIDTH.min, cell.getBoundingClientRect().width, longest * WIDTH.letter + WIDTH.chrome))
}
/** Ctrl+A chooses this text only, not the whole window. */
function pickAll(e: KeyboardEvent): void {
  e.preventDefault()
  e.stopPropagation()
  getSelection()?.selectAllChildren(e.currentTarget as HTMLElement)
}
</script>

<template>
  <Popover v-model:open="open" :anchor="anchor" :width="width" align-left :chrome="0" tabindex="-1" class="cell-pop tw:py-8 tw:px-10 tw:overflow-auto tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-text tw:font-data tw:text-[12px] tw:leading-[1.45] tw:whitespace-pre-wrap tw:[overflow-wrap:anywhere] tw:select-text tw:cursor-text tw:outline-none" @keydown.ctrl.a="pickAll" @keydown.meta.a="pickAll">{{ text }}</Popover>
</template>
