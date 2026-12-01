<script setup lang="ts">
/**
 * The terminal's bottom panel (as in VS Code), opened by TERMINAL in the status line, whatever section is open. One
 * panel of the main window, the terminal moved into it once and kept there: pinned — in the window's grid (the
 * sections above make room for it); popped — floating over the sections, held to the status line. Pinning only changes
 * how it stands — nothing is moved, made anew or swapped. The browser's native pages are drawn over the window, so a
 * popped panel registers itself as floating: the pages are given only what it leaves clear (lib/browser
 * floatingPanels). Its head dragged up or down — its height; height and pinning kept (lib/termDock). Esc stays the
 * shell's: only the button or × close it.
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
const togglePin = () => void (termDock.pinned = !termDock.pinned)
const close = () => void (termDock.open = false)

// popped: floating over the sections (shown or not — a hidden one has no box and leaves the pages whole)
watch(
  [panel, () => termDock.pinned],
  ([el, pinned], [was]) => {
    if (was && was !== el) floatingPanels.delete(was)
    if (!el) return
    if (pinned) floatingPanels.delete(el)
    else floatingPanels.add(el)
  },
  { immediate: true },
)
</script>

<template>
  <section
    v-show="dockOn"
    ref="panel"
    class="tw:flex tw:flex-col tw:min-h-0 tw:bg-panel tw:[&.pop]:fixed tw:[&.pop]:left-0 tw:[&.pop]:right-0 tw:[&.pop]:bottom-24 tw:[&.pop]:z-1200 tw:[&.pop]:border tw:[&.pop]:border-border-2 tw:[&.pop]:border-b-0 tw:[&.pop]:[box-shadow:var(--shadow-pop-edge)] tw:[&.pop]:overflow-hidden tw:[&.pin]:relative tw:[&.pin]:flex-none tw:[&.pin]:border-t tw:[&.pin]:border-t-border-2"
    :class="termDock.pinned ? 'pin' : 'pop'"
    :style="{ height: `${height}px` }"
  >
    <TermDockHead :height="height" :win-h="winH" :pinned="termDock.pinned" @resize="setHeight" @pin="togglePin" @close="close" />
    <div ref="box" class="tw:flex-1 tw:min-h-0" :style="{ zoom: zoom / 100 }"></div>
  </section>
</template>
