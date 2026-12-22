import { computed, ref, watch } from 'vue'
import { laneIsFree, layoutLanes, MINUTE } from '@shared/timeline'
import type { DayData, Entry, Ms, Selection } from '@shared/types'
import { snap } from '../../lib/viewport'
import { pointIn } from '../../lib/cssZoom'
import { flushStart, laneAtOffset } from '@shared/tracker/timelineRanges'
import { LANE_GAP, useTimelineLanes, type BlockView } from './useTimelineLanes'
import type { TimelineScale } from './useTimelineScale'

/** What the pointer handling reads from the timeline's props. */
export interface TimelineDragProps {
  data: DayData
  now?: Ms
  bounds: [Ms, Ms]
  selection: Selection | null
  selectedId?: string
}

/** The timeline's events the pointer raises. */
export interface TimelineDragEmit {
  (e: 'selection', sel: Selection | null, commit: boolean): void
  (e: 'select', id: string): void
  (e: 'move', change: { id: string; start: Ms; end: Ms; lane: number }): void
  /** Ctrl + drag of a block: a copy of it put there (the block itself stays). */
  (e: 'copy', change: { id: string; start: Ms; end: Ms; lane?: number }): void
  (e: 'resize', change: { id: string; start: Ms; end: Ms }): void
  (e: 'pin', t: Ms | undefined): void
}

/** A pointer gesture in progress on the timeline. */
type Drag =
  | { type: 'create'; x0: number; t0: Ms; t1: Ms; moved: boolean; hitId?: string; ctrl: boolean }
  | { type: 'sel'; edge: 'start' | 'end' }
  | { type: 'resize'; id: string; edge: 'start' | 'end'; start: Ms; end: Ms; x0: number; moved: boolean }
  | { type: 'move'; id: string; x0: number; y0: number; t0: Ms; offset: Ms; dur: Ms; start: Ms; lane: number; moved: boolean; copy: boolean }
  | { type: 'pin'; x0: number; t0: Ms; moved: boolean }
  | { type: 'pan'; x0: number; from0: Ms; span: number; moved: boolean; middle?: boolean }

/** The copy a Ctrl + drag carries (shown as a block of its own; the original stays). */
export const COPY_ID = '__copy'
/** How long a released drag keeps its geometry on screen while the saved state comes back. */
const PENDING_MS = 2000
/** A moved block overlapping one of its lane by less than this (px) stands flush with it instead of taking a new lane. */
const FLUSH_PX = 16
/** ← / → move the selection's edge a step back / forward. */
const SEL_KEYS: Partial<Record<string, 1 | -1>> = { ArrowLeft: -1, ArrowRight: 1 }

/**
 * The timeline's pointer: click → divider; press + drag on empty space (or Shift + drag anywhere) → range;
 * drag a block → move it (vertically into a free lane), Ctrl + drag → a copy of it; its edge → resize; Ctrl + click
 * → multi-select;
 * the axis or the middle button → pan. Pointer capture keeps the gesture on the canvas.
 */
export function useTimelineDrag(props: TimelineDragProps, scale: TimelineScale, emit: TimelineDragEmit, markManual: () => void) {
  const { vp, from, to, canvas, width, rawTimeAt, timeAt, snapPoints, makeSel, selEnd } = scale
  const drag = ref<Drag>()
  const hoverT = ref<Ms>()
  /** Ctrl+click multi-selection. */
  const multi = ref<Set<string>>(new Set())
  /** The time divider placed by a click. */
  const pinT = ref<Ms>()
  watch(pinT, (t) => emit('pin', t))
  /** A released move / resize shown until the saved state catches up — no snap-back flicker. */
  const pending = ref<{ id: string; start: Ms; end: Ms; lane?: number }>()
  watch(
    () => props.data.entries,
    (list) => {
      const p = pending.value
      if (p && list.some((e) => e.id === p.id && e.start === p.start && e.end === p.end && (p.lane === undefined || e.lane === p.lane))) pending.value = undefined
    },
  )

  /** The block being dragged (a copy — the copy, not its original). */
  const draggedId = (d: Extract<Drag, { type: 'move' }>) => (d.copy ? COPY_ID : d.id)
  /** The copy a Ctrl + drag carries: the original's look at the dragged place. */
  const ghost = computed<Entry | undefined>(() => {
    const d = drag.value
    if (d?.type !== 'move' || !d.copy || !d.moved) return undefined
    const src = props.data.entries.find((x) => x.id === d.id)
    return src && { ...src, id: COPY_ID, start: d.start, end: d.start + d.dur, lane: d.lane, outlook: undefined, series: undefined }
  })
  /** The day's blocks as drawn (with the copy being dragged). */
  const shownEntries = computed(() => (ghost.value ? [...props.data.entries, ghost.value] : props.data.entries))
  /** A block's geometry with the drag in progress (or the pending one) applied. */
  function preview(e: Entry): BlockView | Entry {
    const d = drag.value
    if (d?.type === 'resize' && d.id === e.id && d.moved) return { start: d.start, end: d.end }
    if (d?.type === 'move' && draggedId(d) === e.id && d.moved) return { start: d.start, end: d.start + d.dur, lane: d.lane }
    const p = pending.value
    return p && p.id === e.id ? { start: p.start, end: p.end, lane: p.lane ?? e.lane } : e
  }
  const movingId = computed(() => (drag.value?.type === 'move' ? draggedId(drag.value) : drag.value?.type === 'resize' ? drag.value.id : pending.value?.id))
  const lanes = useTimelineLanes(() => shownEntries.value, preview, () => movingId.value)
  /** Resize handles only where there is room — otherwise the whole block is a click target. */
  const wide = (e: Entry) => ((preview(e).end - preview(e).start) / (to.value - from.value)) * width.value >= 26

  function capture(e: PointerEvent): void {
    canvas.value?.setPointerCapture(e.pointerId)
  }

  /**
   * Press on a lane: a block starts a move (not Outlook's, not with Shift) — with Ctrl, a copy's (a Ctrl + click
   * without moving still picks it for several); elsewhere a range.
   */
  function onLaneDown(e: PointerEvent): void {
    if (e.button !== 0) return
    const t = timeAt(e.clientX)
    const id = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-entry]')?.dataset.entry
    const hit = id ? props.data.entries.find((x) => x.id === id) : undefined
    if (hit && !hit.outlook && !e.shiftKey) {
      const raw = rawTimeAt(e.clientX)
      drag.value = { type: 'move', id: hit.id, x0: e.clientX, y0: e.clientY, t0: raw, offset: raw - hit.start, dur: hit.end - hit.start, start: hit.start, lane: lanes.laneOf(hit.id), moved: false, copy: e.ctrlKey }
    } else drag.value = { type: 'create', x0: e.clientX, t0: t, t1: t, moved: false, hitId: hit?.id, ctrl: e.ctrlKey }
    capture(e)
  }

  /** The time chip of the divider: drag left/right to select from that moment (works over blocks too). */
  function onPinDown(e: PointerEvent): void {
    if (e.button !== 0 || pinT.value === undefined) return
    e.stopPropagation()
    drag.value = { type: 'pin', x0: e.clientX, t0: pinT.value, moved: false }
    capture(e)
  }

  /** A selection edge handle. */
  function onSelHandle(e: PointerEvent, edge: 'start' | 'end'): void {
    e.stopPropagation()
    drag.value = { type: 'sel', edge }
    capture(e)
  }

  /** A block's edge (an Outlook meeting is Outlook's). */
  function onResizeDown(e: PointerEvent, entry: Entry, edge: 'start' | 'end'): void {
    e.stopPropagation()
    if (entry.outlook) return
    drag.value = { type: 'resize', id: entry.id, edge, start: entry.start, end: entry.end, x0: e.clientX, moved: false }
    capture(e)
  }

  /** Middle button held anywhere on the timeline: scroll horizontally. */
  function onMiddleDown(e: PointerEvent): void {
    if (e.button !== 1) return
    e.preventDefault()
    e.stopPropagation()
    drag.value = { type: 'pan', x0: e.clientX, from0: from.value, span: to.value - from.value, moved: false, middle: true }
    capture(e)
  }

  /** The axis drags the window. */
  function onAxisDown(e: PointerEvent): void {
    drag.value = { type: 'pan', x0: e.clientX, from0: from.value, span: to.value - from.value, moved: false }
    capture(e)
  }

  /** No gesture: the hover time line (not between fanned-out notes). */
  function trackHover(e: PointerEvent): void {
    if (!canvas.value) return
    const r = canvas.value.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right) return void (hoverT.value = undefined)
    if ((e.target as HTMLElement | null)?.closest?.('.fanzone, [data-note]')) return void (hoverT.value = undefined)
    hoverT.value = rawTimeAt(e.clientX)
  }

  /**
   * A moved block: snapped start, flush with a block of its lane it barely overlaps (FLUSH_PX), and the lane under
   * the pointer (incl. the empty one) if that slot is free.
   */
  function dragBlock(d: Extract<Drag, { type: 'move' }>, e: PointerEvent): void {
    const msPerPx = (to.value - from.value) / width.value
    const raw = rawTimeAt(e.clientX) - d.offset
    const snapped = snap(raw, snapPoints.value.filter((p) => p !== d.start), msPerPx)
    // (a copy's original keeps its place — it is not the one moving)
    const others = d.copy ? props.data.entries : props.data.entries.filter((x) => x.id !== d.id)
    const layout = layoutLanes(others)
    const clamp = (t: Ms) => Math.max(props.bounds[0], Math.min(t, props.bounds[1] - d.dur))
    const startOn = (lane: number) => clamp(flushStart(snapped, d.dur, others.filter((x) => (layout.get(x.id)?.lane ?? 0) === lane), FLUSH_PX * msPerPx))
    d.start = startOn(d.lane)
    const el = lanes.mainLane.value
    if (!el) return
    const r = el.getBoundingClientRect()
    if (e.clientY < r.top || e.clientY > r.bottom) return
    // (the lanes and their scroll are the timeline's own px: the pointer's too)
    const want = laneAtOffset(pointIn(el, e).y + el.scrollTop - 5, lanes.laneH.value, LANE_GAP, lanes.totalLanes.value)
    if (want === d.lane) return
    const there = startOn(want)
    if (laneIsFree(props.data.entries, want, there, there + d.dur, d.copy ? undefined : d.id)) {
      d.lane = want
      d.start = there
    }
  }

  function onMove(e: PointerEvent): void {
    const d = drag.value
    if (!d) return trackHover(e)
    hoverT.value = undefined
    if (d.type === 'pan') {
      d.moved ||= Math.abs(e.clientX - d.x0) > 3
      const r = canvas.value!.getBoundingClientRect()
      const a = d.from0 + ((d.x0 - e.clientX) / r.width) * d.span
      markManual()
      vp.setRange([a, a + d.span])
      return
    }
    const t = timeAt(e.clientX)
    switch (d.type) {
      case 'create':
        d.t1 = t
        d.moved ||= Math.abs(e.clientX - d.x0) > 4
        if (d.moved) emit('selection', makeSel(Math.min(d.t0, d.t1), Math.max(d.t0, d.t1)), false)
        return
      case 'sel': {
        const s = props.selection
        if (!s) return
        if (d.edge === 'start') emit('selection', { ...s, start: Math.min(t, selEnd.value - MINUTE) }, false)
        else emit('selection', makeSel(s.start, Math.max(t, s.start + MINUTE)), false)
        return
      }
      case 'resize':
        d.moved ||= Math.abs(e.clientX - d.x0) > 3
        if (!d.moved) return
        if (d.edge === 'start') d.start = Math.min(t, d.end - MINUTE)
        else d.end = Math.max(t, d.start + MINUTE)
        return
      case 'pin':
        d.moved ||= Math.abs(e.clientX - d.x0) > 3
        if (d.moved) emit('selection', makeSel(Math.min(d.t0, t), Math.max(d.t0, t)), false)
        return
      case 'move':
        d.moved ||= Math.abs(e.clientX - d.x0) > 4 || Math.abs(e.clientY - d.y0) > 6
        if (d.moved) dragBlock(d, e)
        return
    }
  }

  /** Keeps a released geometry on screen for a while (see `pending`). */
  function hold(p: { id: string; start: Ms; end: Ms; lane?: number }): void {
    pending.value = p
    setTimeout(() => pending.value?.id === p.id && (pending.value = undefined), PENDING_MS)
  }

  function onUp(): void {
    const d = drag.value
    // the lane a moved block is shown on comes from the live preview — read it before the drag is cleared
    const dropLane = d?.type === 'move' ? lanes.laneOf(draggedId(d)) : 0
    drag.value = undefined
    if (!d) return
    switch (d.type) {
      case 'pin':
        if (!d.moved) return
        pinT.value = undefined
        if (props.selection) emit('selection', props.selection, true)
        return
      case 'move': {
        if (!d.moved) return d.copy ? toggleMulti(d.id) : clickBlock(d.id, d.t0)
        const change = { id: d.id, start: d.start, end: d.start + d.dur, lane: dropLane } // the lane it is shown on is the lane it keeps
        if (d.copy) return emit('copy', change)
        hold({ ...change })
        return emit('move', change)
      }
      case 'resize':
        // a click on the edge of a narrow block still selects it
        if (!d.moved) return clickBlock(d.id, d.edge === 'start' ? d.start : d.end)
        hold({ id: d.id, start: d.start, end: d.end })
        return emit('resize', { id: d.id, start: d.start, end: d.end })
      case 'pan':
        // a plain (left) click on the time axis drops the marker
        if (!d.moved && !d.middle) emit('selection', null, true)
        return
      case 'sel':
        if (props.selection) emit('selection', props.selection, true)
        return
      case 'create':
        return releaseCreate(d)
    }
  }

  /** A drag on empty space ends a range; a plain click: Ctrl → multi-select, a block → highlight, empty → divider. */
  function releaseCreate(d: Extract<Drag, { type: 'create' }>): void {
    if (d.moved) {
      pinT.value = undefined
      multi.value = new Set()
      return emit('selection', makeSel(Math.min(d.t0, d.t1), Math.max(d.t0, d.t1)), true)
    }
    if (d.hitId && d.ctrl) return toggleMulti(d.hitId)
    if (d.hitId) return clickBlock(d.hitId, d.t0)
    multi.value = new Set()
    pinT.value = d.t0
    emit('selection', null, true)
  }

  /** A block clicked: highlighted, the divider at the moment (unless a range is selected). */
  function clickBlock(id: string, t: Ms): void {
    multi.value = new Set()
    if (!props.selection) pinT.value = t
    emit('select', id)
  }

  /** Ctrl + click: the block joins / leaves the multi-selection (the highlighted one joins first). */
  function toggleMulti(id: string): void {
    const s = new Set(multi.value)
    if (props.selectedId && !s.size) s.add(props.selectedId)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    multi.value = s
  }

  /** Esc drops everything; ←/→ move the selection's end (Shift — its start; Alt — by 5 minutes). */
  function onKey(e: KeyboardEvent): void {
    const s = props.selection
    if (e.key === 'Escape') {
      multi.value = new Set()
      pinT.value = undefined
      return emit('selection', null, true)
    }
    const dir = SEL_KEYS[e.key]
    if (!s || !dir) return
    e.preventDefault()
    const delta = dir * (e.altKey ? 5 : 1) * MINUTE
    if (e.shiftKey) emit('selection', { ...s, start: Math.min(s.start + delta, selEnd.value - MINUTE) }, true)
    else emit('selection', makeSel(s.start, Math.min(Math.max(selEnd.value + delta, s.start + MINUTE), props.bounds[1])), true)
  }

  return { drag, hoverT, multi, pinT, preview, wide, lanes, shownEntries, onLaneDown, onPinDown, onSelHandle, onResizeDown, onMiddleDown, onAxisDown, onMove, onUp, onKey }
}
