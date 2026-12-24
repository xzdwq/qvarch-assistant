<script setup lang="ts">
/**
 * A picture's right edge: dragged — its width (shown at once, kept when let go; Esc — as it was), two clicks — back
 * to its own size. Its parent (positioned) is what is resized; `within` — what it may not be wider than (the note).
 */
import { onBeforeUnmount, ref } from 'vue'
import { imageWidth } from '@shared/mediaEmbed'
import { pointerTravel } from '@renderer/lib/cssZoom'
import { useEscLayer } from '@renderer/lib/usePopover'

const props = defineProps<{ width: () => number; within: () => HTMLElement | null | undefined }>()
const emit = defineEmits<{ drag: [px: number | undefined]; done: [px: number]; reset: [] }>()

/** The room there is now: the width inside `within`, its paddings left out. */
function room(): number {
  const el = props.within()
  if (!el) return 0
  const s = getComputedStyle(el)
  return Math.floor(el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))
}

const dragging = ref(false)
/** Ends the drag going on (nothing kept). */
let stop: (() => void) | undefined
function onDown(e: PointerEvent): void {
  if (e.button !== 0) return
  stop?.()
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const d = pointerTravel(e)
  const start = props.width()
  const max = room()
  let now: number | undefined
  const move = (m: PointerEvent) => {
    const w = imageWidth(start + d(m).x, max)
    // (a press with no way gone is not a drag: two of them put its own size back)
    if (now === undefined && Math.abs(d(m).x) < 3) return
    dragging.value = true
    if (w !== now) emit('drag', (now = w))
  }
  const end = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', cancel)
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    dragging.value = false
    stop = undefined
  }
  const cancel = () => {
    end()
    emit('drag', undefined)
  }
  const up = () => {
    end()
    if (now !== undefined && now !== start) emit('done', now)
    emit('drag', undefined)
  }
  stop = cancel
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', cancel)
}
useEscLayer(dragging, () => stop?.())
onBeforeUnmount(() => stop?.())
</script>

<template>
  <div
    class="tw:group/wgrip tw:absolute tw:top-0 tw:bottom-0 tw:-right-6 tw:flex tw:items-center tw:justify-center tw:w-12 tw:cursor-ew-resize tw:select-none tw:touch-none"
    title="Потяните — ширина, двойной клик — исходный размер, Esc — отменить"
    @pointerdown.prevent="onDown"
    @mousedown.prevent
    @click.stop
    @dblclick.prevent.stop="emit('reset')"
  >
    <span class="tw:w-4 tw:h-36 tw:max-h-[60%] tw:rounded-[2px] tw:bg-border-2 tw:opacity-0 tw:group-hover/im:opacity-100 tw:group-hover/wgrip:bg-accent" :class="{ 'tw:opacity-100! tw:bg-accent!': dragging }"></span>
  </div>
</template>
