<script setup lang="ts">
/**
 * A note's minimap beside its text (as in a code editor): the document drawn small, the visible part as a slider.
 * A click puts the view there, a drag moves it, the wheel scrolls the note. Painted again when the text, its
 * heights, the scroll, the size or the theme change (one frame at most).
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { EditorView } from '@codemirror/view'
import { MINIMAP_SCALE, sliderOf, viewTopForSlider, type MinimapGeometry } from '@shared/notebook/minimap'
import { onViewChange } from '../editor/minimap/minimapFeed'
import { paintMinimap } from '../editor/minimap/paintMinimap'
import { cssZoomOf, pointIn } from '@renderer/lib/cssZoom'
import { themeVersion } from '@renderer/lib/themeSignal'

const props = defineProps<{
  view: EditorView
  /** What scrolls the note (the text and what is above it). */
  scroller: HTMLElement
}>()
const box = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
let hot = false

/** Where the view is now: the document's height, the visible part in document px, the map's height. */
function geometry(): MinimapGeometry {
  // rects come in window px, the document's heights in its own (the window's zoom taken out)
  const top = props.scroller.getBoundingClientRect().top
  const viewTop = (top - props.view.documentTop) / cssZoomOf(props.scroller)
  return { docH: props.view.contentHeight, viewH: props.scroller.clientHeight, viewTop, mapH: box.value?.clientHeight ?? 0, scale: MINIMAP_SCALE }
}

let frame = 0
function paint(): void {
  frame = 0
  const c = canvas.value
  const b = box.value
  if (!c || !b || !b.clientHeight) return
  paintMinimap(c, props.view, geometry(), b.clientWidth, b.clientHeight, hot)
}
const schedule = () => void (frame ||= requestAnimationFrame(paint))

/** The view moved so that the slider's top is at `top` (map px). */
function slideTo(top: number): void {
  const g = geometry()
  props.scroller.scrollTop += viewTopForSlider(top, g) - g.viewTop
}
/** A press: on the slider — it is dragged where it was taken; elsewhere — its middle goes there, then dragged. */
function onDown(e: PointerEvent): void {
  if (e.button !== 0) return
  e.preventDefault()
  const c = canvas.value!
  const y = pointIn(c, e).y
  const s = sliderOf(geometry())
  const grab = y >= s.top && y <= s.top + s.height ? y - s.top : s.height / 2
  slideTo(y - grab)
  c.setPointerCapture(e.pointerId)
  const move = (m: PointerEvent) => slideTo(pointIn(c, m).y - grab)
  const up = () => {
    c.removeEventListener('pointermove', move)
    c.removeEventListener('pointerup', up)
    c.removeEventListener('pointercancel', up)
  }
  c.addEventListener('pointermove', move)
  c.addEventListener('pointerup', up)
  c.addEventListener('pointercancel', up)
}
/** The wheel over the map scrolls the note. */
function onWheel(e: WheelEvent): void {
  if (e.ctrlKey || e.metaKey) return
  e.preventDefault()
  props.scroller.scrollBy({ top: e.deltaY })
}
function setHot(on: boolean): void {
  hot = on
  schedule()
}

watch(themeVersion, schedule)
let unfeed = () => {}
const sized = new ResizeObserver(schedule)
onMounted(() => {
  unfeed = onViewChange(props.view, schedule)
  props.scroller.addEventListener('scroll', schedule, { passive: true })
  sized.observe(box.value!)
  sized.observe(props.scroller)
  schedule()
})
onBeforeUnmount(() => {
  unfeed()
  props.scroller.removeEventListener('scroll', schedule)
  sized.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <div ref="box" class="tw:relative tw:flex-none tw:w-96 tw:border-l tw:border-l-border tw:overflow-hidden" title="Миникарта: клик или перетаскивание — перейти">
    <canvas ref="canvas" class="tw:absolute tw:inset-0 tw:block tw:w-full tw:h-full" @pointerdown="onDown" @wheel="onWheel" @pointerenter="setHot(true)" @pointerleave="setHot(false)"></canvas>
  </div>
</template>
