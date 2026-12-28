import { computed, ref, shallowRef, type Ref } from 'vue'
import { pointIn } from '@renderer/lib/cssZoom'
import { flip } from '@renderer/lib/flip'
import { usePointerDrag } from '@renderer/lib/pointerDrag'
import { columnMove, isSameOrder, joinedColumns, moveColumns, stepTarget, withColumnMove, type ColumnMove, type HeadPart, type MoveTarget, type TableModel } from './model'

/** A head's cell under the pointer: what it is in the table as it is kept (not as it is shown while dragged). */
const PART_KINDS = { col: (i: number): HeadPart => ({ kind: 'col', c: i }), group: (i: number): HeadPart => ({ kind: 'group', group: i }) } as const
const partOf = (el: HTMLElement): HeadPart | undefined => {
  const [kind, i] = (el.dataset.part ?? '').split(':')
  return Object.hasOwn(PART_KINDS, kind) ? PART_KINDS[kind as keyof typeof PART_KINDS](Number(i)) : undefined
}
const samePart = (a: HeadPart, b: HeadPart) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Columns and their groups dragged by their heads: over a column's head — next to it, in its group; over a group's —
 * next to the whole group. While dragged the table is shown as it will be (`view`), its cells travelling to their new
 * places; the table itself changes when let go. Esc — nothing moved.
 */
export function useColumnDrag(t: Ref<TableModel>, save: (now?: boolean) => void, els: { root: () => HTMLElement | undefined; scroller: () => HTMLElement | undefined }, onStart: () => void) {
  const drag = usePointerDrag()
  const source = shallowRef<HeadPart>()
  const move = shallowRef<ColumnMove>()
  /** Where the pointer is, for the name shown by it. */
  const at = ref({ x: 0, y: 0 })
  const view = computed(() => (move.value ? withColumnMove(t.value, move.value) : t.value))
  /** The kept place of a column / a group shown at a place. */
  const originCol = (c: number) => move.value?.order[c] ?? c
  const originGroup = (i: number) => move.value?.groupOrder[i] ?? i
  const label = computed(() => {
    const s = source.value
    if (!s) return ''
    return (s.kind === 'col' ? t.value.head[s.c] : t.value.groups?.[s.group].title) || 'Без названия'
  })
  /** The columns being dragged, by their kept places. */
  const dragged = computed(() => {
    const s = source.value
    if (!s) return new Set<number>()
    const g = s.kind === 'group' ? t.value.groups?.[s.group] : undefined
    const run = s.kind === 'col' ? joinedColumns(t.value, s.c) : { from: g!.c, to: g!.c + g!.cs - 1 }
    return new Set(Array.from({ length: run.to - run.from + 1 }, (_, i) => run.from + i))
  })
  const isDragged = (c: number) => dragged.value.has(originCol(c))

  /** What the pointer is over: by the head's cells where they stand (not where they travel); under the head — the column. */
  function targetAt(e: PointerEvent): MoveTarget | undefined {
    const thead = els.root()?.querySelector('thead')
    if (!thead) return undefined
    const box = thead.getBoundingClientRect()
    const x = Math.min(Math.max(pointIn(thead, e).x, 1), thead.offsetWidth - 1)
    const y = Math.min(Math.max(e.clientY, box.top + 1), box.bottom - 1)
    const here = [...thead.querySelectorAll<HTMLElement>('th[data-part]')].filter((th) => x >= th.offsetLeft && x < th.offsetLeft + th.offsetWidth)
    const inRow = (th: HTMLElement) => {
      const r = th.getBoundingClientRect()
      return y >= r.top && y < r.bottom
    }
    // (a blank over a merged head — its column)
    const th = here.find(inRow) ?? here.at(-1)
    const part = th && partOf(th)
    return part && { part, side: x < th.offsetLeft + th.offsetWidth / 2 ? 'before' : 'after' }
  }
  const show = (next: ColumnMove | undefined) => flip(els.root(), () => (move.value = next))
  function onMove(e: PointerEvent): void {
    at.value = { x: e.clientX, y: e.clientY }
    const target = targetAt(e)
    if (!target || !source.value || samePart(target.part, source.value)) return
    const found = columnMove(t.value, source.value, target)
    if (!found) return
    const next = isSameOrder(t.value, found) ? undefined : found
    if (JSON.stringify(next) !== JSON.stringify(move.value)) void show(next)
  }
  function onDown(e: PointerEvent, part: HeadPart): void {
    drag(e, {
      start: () => {
        onStart()
        source.value = part
      },
      move: onMove,
      drop: () => {
        const m = move.value
        source.value = undefined
        move.value = undefined
        if (!m) return
        moveColumns(t.value, m)
        save(true)
      },
      cancel: () => {
        source.value = undefined
        void show(undefined)
      },
      scrollers: () => [els.scroller()].filter((x) => x !== undefined),
    })
  }

  // ---------- a step left / right (the menus) ----------
  function stepMove(part: HeadPart, dir: 1 | -1): ColumnMove | undefined {
    const target = stepTarget(t.value, part, dir)
    return target && columnMove(t.value, part, target)
  }
  const canStep = (part: HeadPart, dir: 1 | -1) => !!stepMove(part, dir)
  function apply(m: ColumnMove | undefined): void {
    if (!m) return
    onStart()
    // (shown as moved first — the cells travel —, then kept: the same picture)
    void show(m).then(() => {
      if (move.value !== m) return
      move.value = undefined
      moveColumns(t.value, m)
      save(true)
    })
  }
  const step = (part: HeadPart, dir: 1 | -1) => apply(stepMove(part, dir))
  /** A column out of its group, right after it. */
  const leaveGroup = (c: number, group: number) => apply(columnMove(t.value, { kind: 'col', c }, { part: { kind: 'group', group }, side: 'after' }))
  return { view, source, at, label, isDragged, originCol, originGroup, onDown, step, canStep, leaveGroup }
}
