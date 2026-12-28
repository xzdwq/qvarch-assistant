/**
 * The boards a table is shown as — by its own columns (modelColumnBoard) or by the values of one of them (modelBoard) —
 * said the same way for the screen: lanes and cards with their ids, what may go where, and what each act does to the table.
 */
import { HIDDEN_ON_SCREEN } from '../../../shared/notebook/hiddenFields'
import { addColumn, addLane, addToLane, boardLanes, cardLines, cellAt, columnMove, columnType, coveredBy, dateText, groupOf, groupOver, isChecked, isHiddenColumn, isSameOrder, laneCards, moveCard, moveColumns, moveLane, removeColumns, removeLane, writeCell, type BoardBy, type ColumnType, type Side, type TableModel } from './model'
import { addCell, canMoveCell, columnCards, laneColumns, moveCell, type CellAt } from './modelColumnBoard'

export interface BoardCard {
  id: string
  lines: Array<{ title: string; facts: string }>
}
export interface BoardLaneView {
  id: string
  title: string
  /** What it is under (the column's groups). */
  over?: string
  /** Its value's own colour. */
  toned?: boolean
  /** It can be dragged to another place. */
  movable: boolean
  cards: BoardCard[]
}
/** Where a card is put: a lane, and a card there it stands next to (none — after the last one). */
export interface CardSpot {
  lane: string
  beside?: { card: string; side: Side }
}
export interface LaneSpot {
  beside: string
  side: Side
}
export interface Board {
  lanes: (t: TableModel) => BoardLaneView[]
  accepts: (t: TableModel, card: string, lane: string) => boolean
  acceptsLane: (t: TableModel, lane: string, spot: LaneSpot) => boolean
  moveCard: (t: TableModel, card: string, spot: CardSpot) => void
  moveLane: (t: TableModel, lane: string, spot: LaneSpot) => void
  addCard: (t: TableModel, lane: string, text: string) => void
  addLane: (t: TableModel, title: string) => void
  /** A lane with no cards taken away. */
  removeLane: (t: TableModel, lane: string) => void
  /** The cell a card is of (its text is typed there; a click on it opens it). */
  cellOf: (t: TableModel, card: string) => CellAt
  /** A card is its cell's text: typed right on the board (else a click opens the table at its row). */
  typed: boolean
}

/** A cell on a card, by its column's type (the rest — as typed). */
const CARD_TEXT: Partial<Record<ColumnType, (v: string, head: string) => string>> = {
  check: (v, head) => `${head}: ${isChecked(v) ? '✓' : '—'}`,
  date: (v) => dateText(v),
}
const cardText = (t: TableModel, c: number, v: string) => (isHiddenColumn(t, c) ? HIDDEN_ON_SCREEN : (CARD_TEXT[columnType(t, c)]?.(v, t.head[c]) ?? v))

// ---------- by the table's columns ----------
const cellId = (r: number, c: number) => `${r}:${c}`
const cellOfId = (id: string): CellAt => {
  const [r, c] = id.split(':').map(Number)
  return { r, c }
}
const headText = (t: TableModel, c: number) => cellAt(t, -1, coveredBy(t, -1, c)?.c ?? c).trim() || 'Без названия'
/** The names of the groups a column is in, the outer one first. */
function groupsOver(t: TableModel, c: number): string | undefined {
  const names: string[] = []
  for (let g = groupOf(t, c); g !== undefined; g = groupOver(t, g)) names.unshift(t.groups![g].title || 'Без названия')
  return names.join(' / ') || undefined
}
const laneMove = (t: TableModel, lane: string, spot: LaneSpot) => columnMove(t, { kind: 'col', c: Number(lane) }, { part: { kind: 'col', c: Number(spot.beside) }, side: spot.side })
const columnsBoard: Board = {
  typed: true,
  lanes: (t) =>
    laneColumns(t).map((c) => ({
      id: String(c),
      title: headText(t, c),
      over: groupsOver(t, c),
      movable: true,
      cards: columnCards(t, c).map((r) => ({ id: cellId(r, c), lines: [{ title: cardText(t, c, t.rows[r][c]), facts: '' }] })),
    })),
  accepts: (t, card, lane) => canMoveCell(t, cellOfId(card).c, Number(lane)),
  acceptsLane: (t, lane, spot) => {
    const m = laneMove(t, lane, spot)
    return !!m && !isSameOrder(t, m)
  },
  moveCard: (t, card, spot) => moveCell(t, cellOfId(card), Number(spot.lane), spot.beside && { row: cellOfId(spot.beside.card).r, side: spot.beside.side }),
  moveLane: (t, lane, spot) => {
    const m = laneMove(t, lane, spot)
    if (m) moveColumns(t, m)
  },
  addCard: (t, lane, text) => addCell(t, Number(lane), text),
  addLane: (t, title) => {
    // (before the rows' dates standing at the end)
    const at = (laneColumns(t).at(-1) ?? t.head.length - 1) + 1
    addColumn(t, at)
    t.head[at] = title
  },
  removeLane: (t, lane) => void removeColumns(t, [Number(lane)]),
  cellOf: (_, card) => cellOfId(card),
}

// ---------- by a column's values ----------
const valuesBoard = (by: number): Board => {
  const titleCol = by === 0 ? 1 : 0
  return {
    typed: false,
    lanes: (t) =>
      boardLanes(t, by).map((l) => ({
        id: l.value,
        title: l.value || 'Без значения',
        toned: !!l.value,
        // (the one of no value is always the last)
        movable: !!l.value,
        cards: laneCards(t, by, l).map((rows) => ({
          id: String(rows[0]),
          lines: cardLines(t, by, rows).map((x) => ({ title: x.title && cardText(t, x.titleCol, x.title), facts: x.facts.map((f) => cardText(t, f.c, f.v)).join(' · ') })),
        })),
      })),
    accepts: () => true,
    acceptsLane: (_, lane, spot) => !!lane && !!spot.beside && lane !== spot.beside,
    moveCard: (t, card, spot) => moveCard(t, by, Number(card), { value: spot.lane, beside: spot.beside && { row: Number(spot.beside.card), side: spot.beside.side } }),
    moveLane: (t, lane, spot) => moveLane(t, by, lane, spot.beside, spot.side),
    addCard: (t, lane, text) => {
      const r = addToLane(t, by, lane)
      if (titleCol < t.head.length) writeCell(t, r, titleCol, text.trim())
    },
    addLane: (t, title) => addLane(t, by, title),
    removeLane: (t, lane) => removeLane(t, by, lane),
    cellOf: (t, card) => {
      const at = { r: Number(card), c: titleCol }
      // (a cell under a merge — the merge's own)
      return coveredBy(t, at.r, at.c) ?? at
    },
  }
}
export const boardOf = (by: BoardBy): Board => (by === 'columns' ? columnsBoard : valuesBoard(by))

/** The lanes with a card put to its new place (shown while it is dragged). */
export function lanesWithCard(lanes: readonly BoardLaneView[], card: string, spot: CardSpot): BoardLaneView[] {
  const moved = lanes.flatMap((l) => l.cards).find((x) => x.id === card)
  if (!moved) return [...lanes]
  return lanes.map((l) => {
    const cards = l.cards.filter((x) => x.id !== card)
    if (l.id !== spot.lane) return { ...l, cards }
    const near = cards.findIndex((x) => x.id === spot.beside?.card)
    return { ...l, cards: cards.toSpliced(near < 0 ? cards.length : spot.beside!.side === 'before' ? near : near + 1, 0, moved) }
  })
}
/** The lanes with one of them put next to another. */
export function lanesWithLane(lanes: readonly BoardLaneView[], lane: string, spot: LaneSpot): BoardLaneView[] {
  const moved = lanes.find((l) => l.id === lane)
  const rest = lanes.filter((l) => l.id !== lane)
  const at = rest.findIndex((l) => l.id === spot.beside)
  return !moved || at < 0 ? [...lanes] : rest.toSpliced(spot.side === 'before' ? at : at + 1, 0, moved)
}
