<script setup lang="ts">
/**
 * The head of the terminal's bottom panel: TERMINAL, pin, ×; dragged up or down — the panel's height (the pointer held
 * by it till it goes up: dragged far past itself too).
 */
import { dockHeight } from '@shared/terminalDock'
import Icon from '../../components/Icon.vue'

const props = defineProps<{ height: number; winH: number; pinned: boolean }>()
const emit = defineEmits<{ resize: [h: number]; pin: []; close: [] }>()
let drag: { y: number; h: number } | undefined
function startDrag(e: PointerEvent): void {
  if ((e.target as HTMLElement).closest('button')) return
  drag = { y: e.clientY, h: props.height }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
const onDrag = (e: PointerEvent) => drag && emit('resize', dockHeight(drag.h + drag.y - e.clientY, props.winH))
const endDrag = () => (drag = undefined)
const iconBtn = 'tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:text-accent-fg'
</script>

<template>
  <div class="tw:relative tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-24 tw:px-10 tw:cursor-ns-resize tw:select-none tw:text-muted tw:font-data tw:text-[10.5px] tw:tracking-[0.05em]" title="Потяните вверх или вниз — высота панели" @pointerdown="startDrag" @pointermove="onDrag" @pointerup="endDrag" @pointercancel="endDrag">
    <span class="tw:absolute tw:left-1/2 tw:top-3 tw:w-36 tw:h-3 tw:-ml-18 tw:rounded-full tw:bg-white/14"></span>
    <Icon name="terminal" :size="12" class="tw:text-accent-fg" />TERMINAL
    <span class="tw:flex-1"></span>
    <button :class="[iconBtn, { on: pinned }]" :title="pinned ? 'Открепить: панель всплывает поверх окна' : 'Закрепить внизу окна: разделы подвинутся'" @click="emit('pin')"><Icon name="pin" :size="12" /></button>
    <button :class="iconBtn" title="Скрыть (так же — TERMINAL в строке состояния)" @click="emit('close')"><Icon name="x" :size="12" /></button>
  </div>
</template>
