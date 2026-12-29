/**
 * Where a dragged tab goes among the drawn items of a pane's tabs: a row (over the page) or a column (beside it; the
 * pinned tabs stand in it as a grid of icons, every other item takes a line of its own). Pure geometry in the list's px.
 */
export const TAB_FLOWS = ['row', 'column'] as const
export type TabFlow = (typeof TAB_FLOWS)[number]

/** An item's box in the list; `span` — how many of the pane's tabs it stands for. */
export interface DropItem {
  x: number
  y: number
  w: number
  h: number
  span: number
}
export interface DropPoint {
  x: number
  y: number
}

/** The middle part of a grouped tab (along the list) where a tab dropped joins its group; nearer the edges — the order. */
const GROUP_DROP = { from: 0.3, to: 0.7 }
/** An item wider than this share of a column takes its line whole: passed downwards, not sideways. */
const WHOLE_LINE = 0.5

/** How far the point is along an item (0 — its start, 1 — its end), the way the list goes there. */
function along(it: DropItem, pt: DropPoint, flow: TabFlow, listWidth: number): number {
  const down = flow === 'column' && it.w > listWidth * WHOLE_LINE
  return down ? (pt.y - it.y) / it.h : (pt.x - it.x) / it.w
}
/** The item is passed by the point: it stays before the dragged tab. */
function passed(it: DropItem, pt: DropPoint, flow: TabFlow, listWidth: number): boolean {
  if (flow === 'column') {
    // (another line of the column: above the point — passed, below it — not yet)
    if (pt.y > it.y + it.h) return true
    if (pt.y < it.y) return false
  }
  return along(it, pt, flow, listWidth) > 0.5
}
/** The dragged tab's place among the pane's other tabs (`items` — without the dragged one). */
export function dropIndex(items: readonly DropItem[], pt: DropPoint, flow: TabFlow, listWidth: number): number {
  return items.reduce((n, it) => (passed(it, pt, flow, listWidth) ? n + it.span : n), 0)
}
/** The item whose middle the point is over (a drop there joins its group); none — only the order changes. */
export function middleItem<T extends DropItem>(items: readonly T[], pt: DropPoint, flow: TabFlow, listWidth: number): T | undefined {
  const hit = items.find((it) => pt.x >= it.x && pt.x <= it.x + it.w && (flow === 'row' || (pt.y >= it.y && pt.y <= it.y + it.h)))
  if (!hit) return undefined
  const part = along(hit, pt, flow, listWidth)
  return part >= GROUP_DROP.from && part <= GROUP_DROP.to ? hit : undefined
}
