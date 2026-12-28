import { computed, ref, shallowRef } from 'vue'
import { pointIn } from '@renderer/lib/cssZoom'
import { flip } from '@renderer/lib/flip'
import { usePointerDrag } from '@renderer/lib/pointerDrag'
import { lanesWithCard, lanesWithLane, type Board, type BoardLaneView, type CardSpot, type LaneSpot } from './modelBoards'
import type { TableModel } from './model'

/** What is dragged on a board: a card or a whole lane. */
export interface BoardPart {
  kind: 'card' | 'lane'
  id: string
}
/** A move shown: the lanes as they will be, and what it does to the table. */
interface ShownMove {
  lanes: BoardLaneView[]
  edit: (t: TableModel) => void
}
/** The board's elements the pointer is matched with, by these marks. */
const LANE = '[data-lane]'
const CARDS = '[data-cards]'
const CARD = '[data-card]'

/**
 * Cards and lanes of a board dragged: the board is shown as it will be (`lanes`), its cards travelling to their new
 * places; the table itself changes when let go. Esc — nothing moved.
 */
export function useBoardDrag(table: () => TableModel, board: () => Board, root: () => HTMLElement | undefined, change: (edit: (t: TableModel) => void) => void) {
  const drag = usePointerDrag()
  const source = shallowRef<BoardPart>()
  const shown = shallowRef<ShownMove>()
  const at = ref({ x: 0, y: 0 })
  const kept = computed(() => board().lanes(table()))
  const lanes = computed(() => shown.value?.lanes ?? kept.value)

  const orderOf = (ls: readonly BoardLaneView[]) => JSON.stringify(ls.map((l) => [l.id, l.cards.map((c) => c.id)]))
  function show(next: ShownMove | undefined, still: (key: string) => boolean): void {
    const move = next && orderOf(next.lanes) !== orderOf(kept.value) ? next : undefined
    if (orderOf(move?.lanes ?? kept.value) === orderOf(lanes.value)) return void (shown.value = move)
    void flip(root(), () => (shown.value = move), still)
  }

  const laneEls = () => [...(root()?.querySelectorAll<HTMLElement>(LANE) ?? [])]
  /** The lane under the pointer (above or below it too), by where it stands, not where it travels. */
  function laneAt(e: PointerEvent): { el: HTMLElement; side: LaneSpot['side'] } | undefined {
    const box = root()
    if (!box) return undefined
    const x = pointIn(box, e).x + box.scrollLeft
    const el = laneEls().find((l) => x >= l.offsetLeft && x < l.offsetLeft + l.offsetWidth)
    return el && { el, side: x < el.offsetLeft + el.offsetWidth / 2 ? 'before' : 'after' }
  }
  /** Where the card goes: beside the card of the lane the pointer is by; none — it is over the dragged card itself. */
  function cardSpot(e: PointerEvent, id: string): CardSpot | undefined {
    const lane = laneAt(e)?.el
    const list = lane?.querySelector<HTMLElement>(CARDS)
    if (!lane || !list) return undefined
    const y = pointIn(list, e).y + list.scrollTop
    const cards = [...list.querySelectorAll<HTMLElement>(CARD)].map((el) => ({ card: el.dataset.card!, top: el.offsetTop, h: el.offsetHeight }))
    const own = cards.find((c) => c.card === id)
    if (own && y >= own.top && y < own.top + own.h) return undefined
    const others = cards.filter((c) => c.card !== id)
    const next = others.find((c) => y < c.top + c.h / 2)
    const spot = { lane: lane.dataset.lane! }
    if (next) return { ...spot, beside: { card: next.card, side: 'before' } }
    const last = others.at(-1)
    return { ...spot, beside: last && { card: last.card, side: 'after' } }
  }

  const onMoveOf: Record<BoardPart['kind'], (e: PointerEvent, id: string) => void> = {
    card(e, id) {
      const spot = cardSpot(e, id)
      if (!spot || !board().accepts(table(), id, spot.lane)) return
      // (the card itself stands at its new place at once: on its way it would be cut by its new lane's edge)
      show({ lanes: lanesWithCard(kept.value, id, spot), edit: (t) => board().moveCard(t, id, spot) }, (key) => key.startsWith('lane:') || key === `card:${id}`)
    },
    lane(e, id) {
      const over = laneAt(e)
      const beside = over?.el.dataset.lane
      if (!over || beside === undefined || beside === id) return
      const spot = { beside, side: over.side }
      const next = lanesWithLane(kept.value, id, spot)
      if (orderOf(next) !== orderOf(kept.value) && !board().acceptsLane(table(), id, spot)) return
      // (the cards go with their lanes: they do not travel by themselves)
      show({ lanes: next, edit: (t) => board().moveLane(t, id, spot) }, (key) => key.startsWith('card:'))
    },
  }
  function onDown(e: PointerEvent, part: BoardPart): void {
    drag(e, {
      start: () => (source.value = part),
      move: (ev) => {
        at.value = { x: ev.clientX, y: ev.clientY }
        if (source.value) onMoveOf[source.value.kind](ev, source.value.id)
      },
      drop: () => {
        const edit = shown.value?.edit
        source.value = undefined
        shown.value = undefined
        if (edit) change(edit)
      },
      cancel: () => {
        const other = part.kind === 'lane' ? 'card:' : 'lane:'
        source.value = undefined
        show(undefined, (key) => key.startsWith(other))
      },
      scrollers: () => [root(), ...laneEls().map((l) => l.querySelector<HTMLElement>(CARDS))].filter((x) => !!x),
    })
  }
  return { lanes, source, at, onDown }
}
