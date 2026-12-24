import { onBeforeUnmount, watch, type Ref } from 'vue'
import { isNotchWheel, WheelGlide } from '@shared/wheelGlide'
import { cssZoomOf } from '@renderer/lib/cssZoom'

/** Something under the pointer scrolls by itself that way (a block's result, a chat): the wheel is its. */
function scrollsInside(from: EventTarget | null, box: HTMLElement, dir: number): boolean {
  for (let el = from instanceof Element ? from : null; el && el !== box; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1) continue
    const s = getComputedStyle(el)
    if (!/auto|scroll/.test(s.overflowY) && !(el instanceof HTMLTextAreaElement)) continue
    if (s.overscrollBehaviorY !== 'auto' || (dir < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true
  }
  return false
}

/**
 * While `on`: a mouse wheel scrolls `box` smoothly. A touchpad, the scrollbar, the keys, what scrolls inside a block
 * and a system asked for less motion — as the browser does it. Moved by steps from where the box is at each frame: a
 * change of the text above (the editor keeps the place) is not fought with.
 */
export function useSmoothWheel(box: Ref<HTMLElement | undefined>, on: () => boolean): void {
  const glide = new WheelGlide()
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let last = 0
  /** The part of a pixel a step left over (scrollTop may keep whole ones only). */
  let rest = 0
  function halt(): void {
    cancelAnimationFrame(frame)
    frame = 0
    rest = 0
    glide.stop()
  }
  function tick(now: number): void {
    const el = box.value
    if (!el) return halt()
    const was = el.scrollTop
    const want = glide.step(Math.min(50, Math.max(1, now - last))) + rest
    last = now
    el.scrollTop = was + want
    rest = want - (el.scrollTop - was)
    // (more than a pixel not gone: the end of the note)
    if (Math.abs(rest) > 1 || !glide.left) return halt()
    frame = requestAnimationFrame(tick)
  }
  function onWheel(e: WheelEvent): void {
    const el = box.value
    if (!el || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
    if (calm.matches || !isNotchWheel(e as WheelEvent & { wheelDeltaY?: number }) || scrollsInside(e.target, el, e.deltaY)) return halt()
    e.preventDefault()
    const unit = [1, 16, el.clientHeight][e.deltaMode] ?? 1
    glide.add((e.deltaY * unit) / cssZoomOf(el))
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  const STOPS = ['pointerdown', 'keydown'] as const
  function listen(el: HTMLElement | undefined): void {
    el?.addEventListener('wheel', onWheel, { passive: false })
    for (const t of STOPS) el?.addEventListener(t, halt, true)
  }
  function unlisten(el: HTMLElement | undefined): void {
    halt()
    el?.removeEventListener('wheel', onWheel)
    for (const t of STOPS) el?.removeEventListener(t, halt, true)
  }
  watch(
    () => (on() ? box.value : undefined),
    (el, was) => {
      unlisten(was)
      listen(el)
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(() => unlisten(box.value))
}
