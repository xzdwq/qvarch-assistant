<script setup lang="ts">
/**
 * The terminal's bottom panel (as in VS Code), opened by TERMINAL in the status line, whatever section is open. One
 * panel of the main window, the terminal moved into it once and kept there; it floats over the sections, held to the
 * status line. The browser's native pages are drawn over the window, so the panel registers itself as floating: the
 * pages are given only what it leaves clear (lib/browser floatingPanels). Its head dragged up or down — its height,
 * kept (lib/termDock). Esc stays the shell's: only the button or × close it.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dockHeight } from '@shared/terminalDock'
import { dockOn, termDock, termSlot } from '../../lib/termDock'
import { floatingPanels } from '../../lib/browser'
import TermDockHead from './TermDockHead.vue'

/** The window's zoom, % (the terminal is as big as in its section). */
defineProps<{ zoom: number }>()
const panel = ref<HTMLElement>()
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
  if (panel.value) floatingPanels.delete(panel.value)
})
const height = computed(() => dockHeight(termDock.h, winH.value))
const setHeight = (h: number) => void (termDock.h = h)
const close = () => void (termDock.open = false)

// floating over the sections (shown or not — a hidden one has no box and leaves the pages whole)
watch(
  panel,
  (el, was) => {
    if (was && was !== el) floatingPanels.delete(was)
    if (el) floatingPanels.add(el)
  },
  { immediate: true },
)
</script>

<template>
  <section
    v-show="dockOn"
    ref="panel"
    class="tw:flex tw:flex-col tw:min-h-0 tw:bg-panel tw:fixed tw:left-0 tw:right-0 tw:bottom-24 tw:z-1200 tw:border tw:border-border-2 tw:border-b-0 tw:[box-shadow:var(--shadow-pop-edge)] tw:overflow-hidden"
    :style="{ height: `${height}px` }"
  >
    <TermDockHead :height="height" :win-h="winH" @resize="setHeight" @close="close" />
    <div ref="box" class="tw:flex-1 tw:min-h-0" :style="{ zoom: zoom / 100 }"></div>
  </section>
</template>
