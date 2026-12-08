/**
 * A table's columns typed (like a database's): a choice from the column's own values, a date, a box, progress, a
 * note, a number — kept in the table's settings comment (`types=,select,date`), the cells stay plain Markdown text.
 * A choice's values are the ones the column has (no list kept apart). A table with a choice column can be shown as
 * a board: a lane per value (`board=2` — shown so, by the third column).
 */
import type { TableModel } from './model'

export const COLUMN_TYPES = ['text', 'number', 'select', 'date', 'check', 'progress', 'note'] as const
export type ColumnType = (typeof COLUMN_TYPES)[number]
/** Each type: its name and icon in the column's menu. */
export const COLUMN_TYPE_INFO: Record<ColumnType, { title: string; icon: string }> = {
  text: { title: 'Текст', icon: 'pilcrow' },
  number: { title: 'Число', icon: 'binary' },
  select: { title: 'Выбор из значений', icon: 'tag' },
  date: { title: 'Дата', icon: 'calendar' },
  check: { title: 'Флажок', icon: 'checkSquare' },
  progress: { title: 'Прогресс, %', icon: 'chart' },
  note: { title: 'Заметка', icon: 'note' },
}
const isType = (s: string): s is ColumnType => (COLUMN_TYPES as readonly string[]).includes(s)

/** `types=` read: a type per column (empty or unknown — text). */
export function parseTypes(s: string, n: number): Array<ColumnType | undefined> | undefined {
  const ts = s.split(',').map((x) => (isType(x.trim()) && x.trim() !== 'text' ? (x.trim() as ColumnType) : undefined))
  const out = Array.from({ length: n }, (_, i) => ts[i])
  return out.some(Boolean) ? out : undefined
}
/** `types=` written (none — every column is text). */
export const typesMd = (types: ReadonlyArray<ColumnType | undefined> | undefined, n: number): string | undefined =>
  types?.slice(0, n).some(Boolean) ? types.slice(0, n).map((x) => x ?? '').join(',') : undefined

export const columnType = (t: TableModel, c: number): ColumnType => t.types?.[c] ?? 'text'
/** A column's type set (text — none kept). */
export function setColumnType(t: TableModel, c: number, type: ColumnType): void {
  const ts = Array.from({ length: t.head.length }, (_, i) => t.types?.[i])
  ts[c] = type === 'text' ? undefined : type
  t.types = ts.some(Boolean) ? ts : undefined
  if (t.board === c && type !== 'select') t.board = undefined
}
/** The board shown by a column (none — the table: the lanes' order kept for it); another column — its own order. */
export function setBoard(t: TableModel, c: number | undefined): void {
  // (the lanes' values are the column's own: another column's are not among them)
  if (c !== undefined && t.board !== undefined && c !== t.board) t.lanes = undefined
  t.board = c !== undefined && columnType(t, c) === 'select' ? c : undefined
}

/** A box ticked: `[x]` (as a task's), also ✓ / да / yes / true / 1 typed by hand. */
export const isChecked = (cell: string) => /^(\[[xх]\]|✓|✔|да|yes|true|1|\+)$/i.test(cell.trim())
export const checkCell = (on: boolean) => (on ? '[x]' : '[ ]')
/** Progress, 0…100 (`45`, `45%`, `0.45` → 45); none — not a number. */
export function progressOf(cell: string): number | undefined {
  const s = cell.trim().replace('%', '').replace(',', '.')
  if (!s || !Number.isFinite(Number(s))) return undefined
  const v = Number(s)
  return Math.max(0, Math.min(100, v > 0 && v < 1 && !cell.includes('%') ? v * 100 : v))
}
/** A date cell shown (`2026-12-31` → `31.12.2026`, its time kept); not a date — as typed. */
export function dateText(cell: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?$/.exec(cell.trim())
  return m ? `${m[3]}.${m[2]}.${m[1]}${m[4] ? ` ${m[4]}` : ''}` : cell
}
/** A date cell as a picked date (`YYYY-MM-DD[ HH:mm]`); none — not one. */
export function dateCell(cell: string): { day: string; time?: string } | undefined {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?$/.exec(cell.trim())
  return m ? { day: m[1], ...(m[2] ? { time: m[2] } : {}) } : undefined
}
/** A picked date written into a cell. */
export const dateCellText = (v: { day: string; time?: string }) => (v.time ? `${v.day} ${v.time}` : v.day)
/** A note cell as a link (`[[Name]]` written or not). */
export const noteCellMd = (cell: string) => (!cell.trim() || /\[\[/.test(cell) ? cell : `[[${cell.trim()}]]`)

/** A choice column's values: the column's own, each once, in the order met. */
export function selectOptions(t: TableModel, c: number): string[] {
  const out: string[] = []
  for (const r of t.rows) {
    const v = (r[c] ?? '').trim()
    if (v && !out.includes(v)) out.push(v)
  }
  return out
}
/** A choice's colour: one of the palette's, the same for the same value. */
export function optionTone(value: string, tones: number): number {
  let h = 0
  for (const ch of value.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) | 0
  return (Math.abs(h) % tones) + 1
}

/** A board's lanes: a lane per value of the column (the rows with none — last), each with its rows' indices. */
export function boardLanes(t: TableModel, c: number): Array<{ value: string; rows: number[] }> {
  const met = selectOptions(t, c)
  // (the order fixed first; a value it lacks — after, in the order met)
  const kept = (t.lanes ?? []).filter((v) => met.includes(v))
  const lanes = [...kept, ...met.filter((v) => !kept.includes(v))].map((value) => ({ value, rows: [] as number[] }))
  const none: number[] = []
  t.rows.forEach((r, i) => {
    const v = (r[c] ?? '').trim()
    if (v) lanes.find((l) => l.value === v)!.rows.push(i)
    else none.push(i)
  })
  return [...lanes, ...(none.length ? [{ value: '', rows: none }] : [])]
}
/** The choice columns (a board can be by any of them). */
export const selectColumns = (t: TableModel): number[] => t.head.map((_, c) => c).filter((c) => columnType(t, c) === 'select')
/** A row moved to a lane: its cell in the board's column set to the lane's value. */
export function moveToLane(t: TableModel, row: number, c: number, value: string): void {
  fixLanes(t, c)
  if (t.rows[row]) t.rows[row][c] = value
}
/** The lanes' order as it is now, kept (a lane emptied stays in its place). */
function fixLanes(t: TableModel, c: number): void {
  t.lanes = boardLanes(t, c)
    .map((l) => l.value)
    .filter(Boolean)
}
/** A new row in a lane (its value set); its index. */
export function addToLane(t: TableModel, c: number, value: string): number {
  fixLanes(t, c)
  const row = Array<string>(t.head.length).fill('')
  row[c] = value
  // (after the lane's last row: the table's order is the board's order)
  const lane = boardLanes(t, c).find((l) => l.value === value)
  const at = lane?.rows.length ? lane.rows[lane.rows.length - 1] + 1 : t.rows.length
  t.rows.splice(at, 0, row)
  return at
}

/** A column put at `at`: the types and the board's column follow. */
export function typesInsertCol(t: TableModel, at: number): void {
  if (t.types) t.types.splice(at, 0, undefined)
  if (t.board !== undefined && t.board >= at) t.board++
}
/** The column `at` deleted: the types and the board's column follow. */
export function typesDeleteCol(t: TableModel, at: number): void {
  if (t.types) {
    t.types.splice(at, 1)
    if (!t.types.some(Boolean)) t.types = undefined
  }
  if (t.board === at) ((t.board = undefined), (t.lanes = undefined))
  else if (t.board !== undefined && t.board > at) t.board--
}
