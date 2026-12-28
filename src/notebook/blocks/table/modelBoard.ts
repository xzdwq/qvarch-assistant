/**
 * A table shown as a board (kanban) by one of its choice columns: a lane per value, a card per row. Rows whose cells in
 * that column are merged are one card. A card put into a lane — its cell takes the lane's value; put between two cards —
 * its rows go there in the table too, unless that would tear cells merged in another column (then only the value
 * changes). The lanes' order and the empty ones are kept in the settings (`lanes=`).
 */
import type { TableModel } from './model'
import { coveredBy, cellAt, insertRowAt } from './modelMerges'
import { joined, reorderRows, type Side } from './modelMove'
import { isStampColumn, writeCell } from './modelStamps'
import { columnType, selectOptions, type ColumnType } from './modelTypes'

export interface BoardLane {
  value: string
  rows: number[]
}

// ---------- by which column ----------
/** The types whose values can be lanes. */
const LANE_TYPES: readonly ColumnType[] = ['select', 'text', 'number']
export const boardColumns = (t: TableModel): number[] => t.head.map((_, c) => c).filter((c) => LANE_TYPES.includes(columnType(t, c)) && !isStampColumn(t, c))
/** What a board is made by: the table's own columns, or the values of one of them. */
export type BoardBy = 'columns' | number
/** The table shown as a board (its cells and their columns' types stay as they are); none — as a table again. */
export function setBoard(t: TableModel, by: BoardBy | undefined): void {
  if (typeof by === 'number') {
    if (!boardColumns(t).includes(by)) return
    // (the lanes kept are of one column: another one's are not shown among its values)
    const other = typeof t.board === 'number' && t.board !== by
    if (other || !t.lanes?.some((v) => selectOptions(t, by).includes(v))) t.lanes = undefined
  }
  t.board = by
}

// ---------- the lanes ----------
/** A row's value in a column: under a merge — the merge's. */
const valueAt = (t: TableModel, r: number, c: number) => {
  const m = coveredBy(t, r, c)
  return cellAt(t, m?.r ?? r, m?.c ?? c).trim()
}
/** The board's lanes: the kept ones (empty too), then the values met, the rows with none last. */
export function boardLanes(t: TableModel, c: number): BoardLane[] {
  const kept = t.lanes ?? []
  const values = new Set([...kept, ...t.rows.map((_, r) => valueAt(t, r, c)).filter(Boolean)])
  const lanes: BoardLane[] = [...values].map((value) => ({ value, rows: [] }))
  const none: number[] = []
  t.rows.forEach((_, r) => (lanes.find((l) => l.value === valueAt(t, r, c))?.rows ?? none).push(r))
  return none.length ? [...lanes, { value: '', rows: none }] : lanes
}
/** The rows of one card with row `r` (first, last): the ones merged with it in the board's column. */
const cardOf = (t: TableModel, r: number, c: number) =>
  joined((t.merges ?? []).filter((m) => m.r >= 0 && c >= m.c && c < m.c + m.cs).map((m) => ({ at: m.r, span: m.rs })), r)
/** A lane's cards: each one's rows. */
export function laneCards(t: TableModel, c: number, lane: BoardLane): number[][] {
  return lane.rows.filter((r) => cardOf(t, r, c).from === r).map((r) => rowsOf(cardOf(t, r, c)))
}
const rowsOf = (x: { from: number; to: number }) => Array.from({ length: x.to - x.from + 1 }, (_, i) => x.from + i)

/** The lanes as they are now, kept (one emptied stays in its place). */
function fixLanes(t: TableModel, c: number): void {
  t.lanes = boardLanes(t, c)
    .map((l) => l.value)
    .filter(Boolean)
}
export function addLane(t: TableModel, c: number, value: string): void {
  fixLanes(t, c)
  const v = value.trim()
  if (v && !t.lanes!.includes(v)) t.lanes!.push(v)
}
/** An empty lane taken away (one with cards stays: its values are the table's). */
export function removeLane(t: TableModel, c: number, value: string): void {
  if (boardLanes(t, c).some((l) => l.value === value && l.rows.length)) return
  fixLanes(t, c)
  t.lanes = t.lanes!.filter((v) => v !== value)
}
/** A lane put next to another one. */
export function moveLane(t: TableModel, c: number, value: string, beside: string, side: Side): void {
  if (!value || !beside || value === beside) return
  fixLanes(t, c)
  const rest = t.lanes!.filter((v) => v !== value)
  const at = rest.indexOf(beside)
  if (at >= 0) t.lanes = rest.toSpliced(side === 'before' ? at : at + 1, 0, value)
}

// ---------- the cards ----------
/** Where a card is put: a lane, and a card there it stands next to (none — after the lane's last one). */
export interface CardPlace {
  value: string
  beside?: { row: number; side: Side }
}
/** The card with row `r` put into a lane. */
export function moveCard(t: TableModel, c: number, r: number, place: CardPlace, now?: Date): void {
  if (!t.rows[r]) return
  fixLanes(t, c)
  const card = rowsOf(cardOf(t, r, c))
  const others = boardLanes(t, c).find((l) => l.value === place.value)?.rows.filter((x) => !card.includes(x)) ?? []
  const last = others.at(-1)
  const beside = place.beside && !card.includes(place.beside.row) ? place.beside : !place.beside && last !== undefined ? { row: last, side: 'after' as const } : undefined
  const m = coveredBy(t, r, c)
  writeCell(t, m?.r ?? r, m?.c ?? c, place.value, now)
  if (!beside) return
  const at = cardOf(t, beside.row, c)
  const rest = t.rows.map((_, i) => i).filter((i) => !card.includes(i))
  const i = rest.indexOf(beside.side === 'before' ? at.from : at.to)
  reorderRows(t, rest.toSpliced(beside.side === 'before' ? i : i + 1, 0, ...card))
}
/** A new row in a lane, after its last one; its index. */
export function addToLane(t: TableModel, c: number, value: string): number {
  fixLanes(t, c)
  const last = boardLanes(t, c).find((l) => l.value === value)?.rows.at(-1)
  const at = last === undefined ? t.rows.length : last + 1
  insertRowAt(t, at)
  t.rows[at][c] = value
  return at
}

// ---------- what a card says ----------
/** A line of a card: a row's title and its other cells (their columns — for how they read). */
export interface CardLine {
  titleCol: number
  title: string
  facts: Array<{ c: number; v: string }>
}
/** A card's rows as lines: a merged cell is told once, in its first row and column; the rows' own dates — not told. */
export function cardLines(t: TableModel, by: number, rows: readonly number[]): CardLine[] {
  const titleCol = by === 0 ? 1 : 0
  const told = (r: number, c: number) => {
    const m = coveredBy(t, r, c)
    return !!m && ((m.c !== c && m.c !== by) || (m.r !== r && m.r >= rows[0]))
  }
  const lines = rows.map((r) => ({
    titleCol,
    title: told(r, titleCol) || titleCol >= t.head.length ? '' : valueAt(t, r, titleCol),
    facts: t.head
      .map((_, c) => c)
      .filter((c) => c !== by && c !== titleCol && !isStampColumn(t, c) && !told(r, c))
      .map((c) => ({ c, v: valueAt(t, r, c) }))
      .filter((x) => x.v),
  }))
  return lines.filter((x, i) => !i || x.title || x.facts.length)
}
