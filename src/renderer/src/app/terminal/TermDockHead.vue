<script setup lang="ts">
/**
 * The head of the terminal's bottom panel: TERMINAL, the server of the tab in front (ServerBar), ×; dragged up or down — the panel's height (the pointer held
 * by it till it goes up: dragged far past itself too) — by the server's figures as well: a click there opens them.
 */
import { onBeforeUnmount, ref } from 'vue'
import { dockHeight } from '@shared/terminalDock'
import Icon from '../../components/Icon.vue'
import { shownServer } from '../../lib/serverStats'
import ServerBar from './ServerBar.vue'

const props = defineProps<{ height: number; winH: number }>()
const emit = defineEmits<{ resize: [h: number]; close: [] }>()
/** Moved by less than this — a click (on a server's figure), not a drag. */
const DRAG_FROM = 4
let drag: { y: number; h: number; on: boolean } | undefined
const head = ref<HTMLElement>()
function startDrag(e: PointerEvent): void {
  if (e.button || (e.target as HTMLElement).closest('button')) return
  drag = { y: e.clientY, h: props.height, on: false }
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
}
function onDrag(e: PointerEvent): void {
  if (!drag) return
  if (!drag.on) {
    if (Math.abs(e.clientY - drag.y) < DRAG_FROM) return
    drag.on = true
    head.value?.setPointerCapture(e.pointerId)
  }
  emit('resize', dockHeight(drag.h + drag.y - e.clientY, props.winH))
}
function endDrag(): void {
  stopListening()
  // (the head follows the pointer: the button goes up over the figure it was pressed on — no click of it)
  if (drag?.on) {
    window.addEventListener('click', dropClick, true)
    setTimeout(() => window.removeEventListener('click', dropClick, true))
  }
  drag = undefined
}
const dropClick = (e: MouseEvent) => e.stopPropagation()
function stopListening(): void {
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
}
onBeforeUnmount(stopListening)
const iconBtn = 'tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div ref="head" class="tw:relative tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-24 tw:px-10 tw:cursor-ns-resize tw:select-none tw:text-muted tw:font-data tw:text-[10.5px] tw:tracking-[0.05em]" title="Потяните вверх или вниз — высота панели" @pointerdown="startDrag">
    <span v-if="!shownServer" class="tw:absolute tw:left-1/2 tw:top-3 tw:w-36 tw:h-3 tw:-ml-18 tw:rounded-full tw:bg-wash/14"></span>
    <Icon name="terminal" :size="12" class="tw:text-accent-fg" />TERMINAL
    <ServerBar v-if="shownServer" class="tw:ml-14" :key="shownServer.id" :server="shownServer" />
    <span v-else class="tw:flex-1"></span>
    <button :class="iconBtn" title="Скрыть (так же — TERMINAL в строке состояния)" @click="emit('close')"><Icon name="x" :size="12" /></button>
  </div>
</template>
