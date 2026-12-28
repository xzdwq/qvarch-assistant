/**
 * A table as a board of its own columns: a lane per column, a card per filled cell, from the top down. A card put higher
 * or lower in its lane — the lane's texts change places among the cells they fill (the empty ones stay where they are);
 * put into another lane — its cell is left empty, the text goes into a free cell at its new place (its own row's first),
 * and where there is none the texts there move by one. Merged cells stay as they are: only their texts move.
 */
import type { TableModel } from './model'
import { isHiddenColumn } from './modelColumns'
import { coveredBy, insertRowAt } from './modelMerges'
import type { Side } from './modelMove'
import { isStampColumn, writeCell } from './modelStamps'

export interface CellAt {
  r: number
  c: number
}
/** The columns that are lanes (the rows' own dates — not). */
export const laneColumns = (t: TableModel): number[] => t.head.map((_, c) => c).filter((c) => !isStampColumn(t, c))
/** The rows with a cell of its own in a column (not under a merge). */
const slotsOf = (t: TableModel, c: number): number[] => t.rows.map((_, r) => r).filter((r) => !coveredBy(t, r, c))
/** A lane's cards: the rows of its filled cells. */
export const columnCards = (t: TableModel, c: number): number[] => slotsOf(t, c).filter((r) => t.rows[r][c]?.trim())
/** May a card go there? (A hidden column's text is never shown by moving it, nor a seen one hidden.) */
export const canMoveCell = (t: TableModel, from: number, to: number): boolean => !isStampColumn(t, to) && isHiddenColumn(t, from) === isHiddenColumn(t, to)

/** A text put into a column as its `i`-th card. */
function putCard(t: TableModel, c: number, i: number, text: string, own: number | undefined, now?: Date): void {
  const cards = columnCards(t, c)
  const over = cards[i - 1] ?? -1
  const under = cards[i] ?? t.rows.length
  const slots = slotsOf(t, c)
  const free = slots.filter((r) => r > over && r < under)
  if (free.length) return writeCell(t, free.includes(own ?? -1) ? own! : free[0], c, text, now)
  const isFree = (r: number) => !cards.includes(r)
  const below = slots.find((r) => r > over && isFree(r))
  const above = slots.findLast((r) => r <= over && isFree(r))
  // the texts from here to the nearest free cell move by one: down, or up when there is none below
  if (below === undefined && above === undefined) {
    insertRowAt(t, t.rows.length)
    slots.push(t.rows.length - 1)
  }
  const goesUp = below === undefined && above !== undefined
  const last = below ?? t.rows.length - 1
  const way = goesUp ? slots.filter((r) => r >= above && r <= over).reverse() : slots.filter((r) => r > over && r <= last)
  let carried = text
  for (const r of way) {
    const was = t.rows[r][c]
    writeCell(t, r, c, carried, now)
    carried = was
  }
}
/** A card moved to a lane, next to a card there (none — after the last one). */
export function moveCell(t: TableModel, from: CellAt, to: number, beside?: { row: number; side: Side }, now?: Date): void {
  const text = t.rows[from.r]?.[from.c]
  if (!text?.trim() || !canMoveCell(t, from.c, to) || (from.c === to && beside?.row === from.r)) return
  const rest = columnCards(t, to).filter((r) => from.c !== to || r !== from.r)
  const near = beside ? rest.indexOf(beside.row) : -1
  const i = near < 0 ? rest.length : beside!.side === 'before' ? near : near + 1
  if (from.c === to) {
    const slots = columnCards(t, to)
    const texts = rest.map((r) => t.rows[r][to]).toSpliced(i, 0, text)
    slots.forEach((r, k) => writeCell(t, r, to, texts[k], now))
    return
  }
  writeCell(t, from.r, from.c, '', now)
  putCard(t, to, i, text, from.r, now)
}
/** A new card at a lane's end. */
export const addCell = (t: TableModel, c: number, text: string, now?: Date): void => void (text.trim() && putCard(t, c, columnCards(t, c).length, text.trim(), undefined, now))
