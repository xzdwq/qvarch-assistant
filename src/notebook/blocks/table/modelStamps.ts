/**
 * The dates a table keeps of its rows, as a database does: when a row was made (`created`), when its cells were last
 * changed (`updated`). Kept for every row all the time (`stamps`), seen only in the columns of these types: a column
 * put later, or taken away and put back, has them all. Never typed in; a row moved, sorted, or a column put or deleted
 * — not a change of the row. A row the table knows nothing of (written outside the app) is dated when the app first
 * writes the table.
 */
import { addColumn, removeColumn, tableHash, type TableModel } from './model'
import { coveredBy, mergeAt } from './modelMerges'
import { columnType, COLUMN_TYPE_INFO, type ColumnType } from './modelTypes'

export const STAMP_TYPES = ['created', 'updated'] as const satisfies readonly ColumnType[]
export type StampType = (typeof STAMP_TYPES)[number]
/** A row's dates (`2026-12-28 14:05`); none — not known. */
export type RowStamp = Partial<Record<StampType, string>>

export const isStampColumn = (t: TableModel, c: number): boolean => COLUMN_TYPE_INFO[columnType(t, c)].system === true
/** The column of a kind (none — the table does not show it). */
export const stampColumn = (t: TableModel, type: StampType): number | undefined => {
  const c = t.types?.indexOf(type) ?? -1
  return c < 0 ? undefined : c
}
/** A moment as a date cell has it: `2026-12-28 14:05`. */
export function stampText(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}:${p(now.getMinutes())}`
}
/** The rows' dates, one for each row (the missing ones — not known). */
export function rowStamps(t: TableModel): RowStamp[] {
  const list = (t.stamps ??= [])
  while (list.length < t.rows.length) list.push({})
  list.length = t.rows.length
  return list
}
/** The dates put into the columns that show them. */
function showStamp(t: TableModel, r: number): void {
  const stamp = rowStamps(t)[r]
  t.types?.forEach((x, c) => {
    const type = STAMP_TYPES.find((k) => k === x)
    if (type) t.rows[r][c] = stamp[type] ?? ''
  })
}
function put(t: TableModel, r: number, types: readonly StampType[], now: Date): void {
  if (!t.rows[r]) return
  for (const k of types) rowStamps(t)[r][k] = stampText(now)
  showStamp(t, r)
}
/** A row just made. */
export const stampNewRow = (t: TableModel, r: number, now = new Date()): void => put(t, r, STAMP_TYPES, now)
/** Rows whose cells changed. */
export function stampChanged(t: TableModel, rows: Iterable<number>, now = new Date()): void {
  for (const r of rows) put(t, r, ['updated'], now)
}
/** The dates seen in the columns taken as the rows' own (a table read from its file). */
export function readStampColumns(t: TableModel): void {
  for (const k of STAMP_TYPES) {
    const c = stampColumn(t, k)
    if (c !== undefined) rowStamps(t).forEach((s, r) => (s[k] = t.rows[r][c].trim() || undefined))
  }
}
/** An edit of the dates alone: a table filled from a value is not «edited» by it. */
function asFilled(t: TableModel, edit: () => void): void {
  const same = t.filled !== undefined && t.filled === tableHash(t)
  edit()
  if (same) t.filled = tableHash(t)
}
/** The dates not known yet — this moment. */
export function dateUnknownRows(t: TableModel, now = new Date()): void {
  asFilled(t, () =>
    rowStamps(t).forEach((s, r) => {
      const missing = STAMP_TYPES.filter((k) => !s[k])
      if (missing.length) put(t, r, missing, now)
    }),
  )
}
/** A cell's text changed by the person (row -1 — the head); a merged one — a change of every row it stands over. */
export function writeCell(t: TableModel, r: number, c: number, v: string, now?: Date): void {
  if (r < 0) return void (t.head[c] = v)
  if (!t.rows[r] || isStampColumn(t, c) || t.rows[r][c] === v) return
  t.rows[r][c] = v
  const m = coveredBy(t, r, c) ?? mergeAt(t, r, c) ?? { r, rs: 1 }
  stampChanged(t, Array.from({ length: m.rs }, (_, i) => m.r + i), now)
}

/** The column of a kind put at the table's end with the dates known, or taken away (they are kept on). */
export function setStampColumn(t: TableModel, type: StampType, on: boolean, now?: Date): void {
  const c = stampColumn(t, type)
  if (on === (c !== undefined)) return
  asFilled(t, () => {
    if (c !== undefined) return void removeColumn(t, c)
    const at = t.head.length
    addColumn(t, at)
    t.head[at] = COLUMN_TYPE_INFO[type].title
    t.types = Array.from({ length: at + 1 }, (_, i) => (i === at ? type : t.types?.[i]))
    dateUnknownRows(t, now)
    t.rows.forEach((_, r) => showStamp(t, r))
  })
}

/**
 * The table's rows replaced from outside (`replace` — a value, a file): its own columns taken off before and put back
 * after; a row that came the same as one there was keeps its dates, any other is a new one.
 */
export function keepingStamps(t: TableModel, replace: () => void, now = new Date()): void {
  const kinds = STAMP_TYPES.filter((k) => stampColumn(t, k) !== undefined)
  const dates = [...rowStamps(t)]
  // (a table of dates alone keeps its last column: there is nothing else to replace)
  for (const k of kinds) removeColumn(t, stampColumn(t, k)!)
  const known = new Map<string, RowStamp[]>()
  t.rows.forEach((r, i) => known.set(JSON.stringify(r), [...(known.get(JSON.stringify(r)) ?? []), dates[i]]))
  replace()
  const fresh = (): RowStamp => ({ created: stampText(now), updated: stampText(now) })
  t.stamps = t.rows.map((r) => known.get(JSON.stringify(r))?.shift() ?? fresh())
  for (const k of kinds) setStampColumn(t, k, true, now)
}
