<script setup lang="ts">
/**
 * The terminal's bottom panel (as in VS Code), opened by TERMINAL in the status line, whatever section is open. One
 * panel of the main window, the terminal moved into it once and kept there: a rounded block of the work column, under
 * the sections and beside the chat panel (never over it) — the sections, a browser's native pages too, make room for
 * it as for any block of the layout. Its head dragged up or down — its height, kept (lib/termDock). Esc stays the
 * shell's: only the button or × close it.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { dockHeight } from '@shared/terminalDock'
import { dockOn, termDock, termSlot } from '../../lib/termDock'
import TermDockHead from './TermDockHead.vue'
import { windowBlock } from '../../lib/windowBlocks'

/** The window's zoom, % (the terminal is as big as in its section). */
defineProps<{ zoom: number }>()
const box = ref<HTMLElement>()
const winH = ref(window.innerHeight)
const onResize = () => (winH.value = window.innerHeight)
onMounted(() => {
  termSlot('dock', box.value)
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  termSlot('dock', undefined, box.value)
  window.removeEventListener('resize', onResize)
})
const height = computed(() => dockHeight(termDock.h, winH.value))
const setHeight = (h: number) => void (termDock.h = h)
const close = () => void (termDock.open = false)
</script>

<template>
  <section v-show="dockOn" v-bind="windowBlock" class="tw:flex-none tw:flex tw:flex-col tw:min-h-0 tw:bg-panel tw:border tw:border-border tw:rounded-frame tw:overflow-hidden" :style="{ height: `${height}px` }">
    <TermDockHead :height="height" :win-h="winH" @resize="setHeight" @close="close" />
    <div ref="box" class="tw:flex-1 tw:min-h-0" :style="{ zoom: zoom / 100 }"></div>
  </section>
</template>
