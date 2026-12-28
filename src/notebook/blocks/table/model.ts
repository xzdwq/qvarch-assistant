/**
 * The table component's model: a GFM table in the note, its own settings in a comment over it (invisible in other
 * Markdown viewers) — column widths, the columns' totals, merged cells, the value it is filled from:
 * `<!-- qa:table widths=120,0 sums=1,2:avg merge=0.1.2.1;3.0.1.2 -->`.
 * Below: what the table block does to it (columns, order, chosen cells, filling from a value).
 */
import { rangeBounds, tsvRows, type CellRange } from '../../../shared/gridRange'
import { valueGrid } from '../../../shared/valueGrid'
import { isName, shownHeight } from '../../domain/blockInfo'
import { columnsDelete, columnsInsert, columnsMd, parseHidden, parseVAligns, type VAlign } from './modelColumns'
import { groupsDelete, groupsInsert, groupsMd, parseGroups, type ColumnGroup } from './modelGroups'
import { cellAt, coveredBy, deleteColAt, deleteRowAt, insertColAt, overlaps } from './modelMerges'
import { boardColumns, type BoardBy } from './modelBoard'
import { keepingStamps, readStampColumns, stampText, writeCell, type RowStamp } from './modelStamps'
import { parseStamps, stampsMd } from './modelStampsMd'
import { parseTotals, totalsFitted, totalsMd, type ColumnTotal } from './modelTotals'
import { parseTypes, typesDeleteCol, typesInsertCol, typesMd, type ColumnType } from './modelTypes'

export * from './modelBoard'
export * from './modelColumns'
export * from './modelGroups'
export * from './modelMerges'
export * from './modelMove'
export * from './modelSort'
export * from './modelStamps'
export * from './modelTotals'
export * from './modelValue'
export * from './modelTypes'

/** The settings comment over a table. */
export const TABLE_META = /^<!--\s*qa:table\s+([^>]*?)\s*-->\s*$/
export const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l)
export const isSepRow = (l: string) => /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/.test(l) && l.includes('-')

/** A column's alignment in Markdown: how its separator cell reads and writes, how its cells are padded. */
interface AlignRule {
  /** The separator cell (`:---:`, `---:`, `:---`). */
  mark: RegExp
  /** The separator cell `w` wide. */
  rule: (w: number) => string
  /** A cell's text with `sp` spaces added to line the column up. */
  pad: (s: string, sp: number) => string
}
const ALIGN_RULES = {
  left: { mark: /^:-+$/, rule: (w) => `:${'-'.repeat(w - 1)}`, pad: (s, sp) => s + ' '.repeat(sp) },
  center: { mark: /^:-+:$/, rule: (w) => `:${'-'.repeat(w - 2)}:`, pad: (s, sp) => ' '.repeat(Math.floor(sp / 2)) + s + ' '.repeat(Math.ceil(sp / 2)) },
  right: { mark: /^-+:$/, rule: (w) => `${'-'.repeat(w - 1)}:`, pad: (s, sp) => ' '.repeat(sp) + s },
} satisfies Record<string, AlignRule>
/** No alignment set: a plain separator, the text on the left. */
const NO_ALIGN: AlignRule = { mark: /^-+$/, rule: (w) => '-'.repeat(w), pad: ALIGN_RULES.left.pad }
export type Align = keyof typeof ALIGN_RULES | undefined
const ALIGN_NAMES = Object.keys(ALIGN_RULES) as Array<keyof typeof ALIGN_RULES>
const alignRule = (a: Align): AlignRule => (a ? ALIGN_RULES[a] : NO_ALIGN)
/** A separator cell's alignment. */
const alignOf = (cell: string): Align => ALIGN_NAMES.find((a) => ALIGN_RULES[a].mark.test(cell))
export interface TableModel {
  /** The note's variable it is published under (its rows as objects); none yet — one is given (tableVars). */
  name?: string
  head: string[]
  rows: string[][]
  align: Align[]
  /** Where the text stands in a cell's height, by column (modelColumns; none — not set). */
  valign?: Array<VAlign | undefined>
  /** The columns hidden (modelColumns): dots on the screen, masked for the AI. */
  hidden?: boolean[]
  /** The columns' common heads (modelGroups), the outer ones first. */
  groups?: ColumnGroup[]
  /** Scrolled inside: this tall at most, px (the head stays in sight); none — as tall as its rows. */
  height?: number
  /** Column widths, px (0 — by the content); none — all by the content. */
  widths?: number[]
  /** The columns with a total under them (a sum, an average…), by column. */
  totals?: ColumnTotal[]
  /** Merged cells of the body: from row r, column c — rs rows, cs columns (the text is the first cell's). */
  merges?: Merge[]
  /** «Из переменной»: the value it is filled from (a path into the note's context — rows, resp.body.data). */
  from?: string
  /** What was filled last (its hash): the table not edited since — filled again when the value changes. */
  filled?: string
  /** The cells' text wrapped (by default — one line each, cut with «…»; copied whole). */
  wrap?: boolean
  /** The value it was filled from (its hash): changed while the table was not on screen — seen when it is. */
  srcHash?: string
  /** The columns' types (modelTypes; none — text). */
  types?: Array<ColumnType | undefined>
  /** The rows' dates, kept all the time (modelStamps; read by `rowStamps` — one for each row). */
  stamps?: RowStamp[]
  /** Shown as a board: of its own columns, or by the values of one of them. */
  board?: BoardBy
  /** The board's lanes in their order (fixed once the board is changed: a lane does not jump when its first row leaves). */
  lanes?: string[]
}
export interface Merge {
  r: number
  c: number
  rs: number
  cs: number
}
/** A table row's cells (`\|` — a pipe inside a cell, <br> — a line break). */
function splitRow(l: string): string[] {
  let s = l.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|'
      i++
    } else if (s[i] === '|') {
      cells.push(cur)
      cur = ''
    } else cur += s[i]
  }
  cells.push(cur)
  return cells.map((c) => c.trim().replace(/<br\s*\/?>/gi, '\n'))
}
/** A table's text (its settings comment included) → its model. */
export function parseTable(src: string): TableModel {
  let lines = src.split('\n')
  const wm = TABLE_META.exec(lines[0])
  if (wm) lines = lines.slice(1)
  const head = splitRow(lines[0])
  const align = splitRow(lines[1] ?? '').map(alignOf)
  const n = head.length
  const rows = lines.slice(2).map((l) => {
    const r = splitRow(l)
    return [...r, ...Array(Math.max(0, n - r.length)).fill('')].slice(0, n)
  })
  const t: TableModel = { head, rows, align: [...align, ...Array(Math.max(0, n - align.length)).fill(undefined)].slice(0, n) }
  if (wm) {
    const kv = Object.fromEntries([...wm[1].matchAll(/(\w+)=([^\s]*)/g)].map((m) => [m[1], m[2]]))
    if (kv.widths) {
      const ws = kv.widths.split(',').map((x) => Math.max(0, Math.round(Number(x.trim()) || 0)))
      if (ws.some((x) => x > 0)) t.widths = [...ws, ...Array(Math.max(0, n - ws.length)).fill(0)].slice(0, n)
    }
    if (kv.sums) t.totals = parseTotals(kv.sums, n)
    if (kv.name && isName(kv.name)) t.name = kv.name
    if (kv.var && /^[A-Za-z_$][\w$.[\]"'-]*$/.test(kv.var)) t.from = kv.var
    if (kv.fill) t.filled = kv.fill
    if (kv.src) t.srcHash = kv.src
    if (kv.wrap === '1') t.wrap = true
    if (kv.h) t.height = shownHeight(kv.h)
    if (kv.groups) t.groups = parseGroups(kv.groups, n)
    if (kv.types) t.types = parseTypes(kv.types, n)
    if (kv.valign) t.valign = parseVAligns(kv.valign, n)
    if (kv.hide) t.hidden = parseHidden(kv.hide, n)
    if (kv.board === 'columns') t.board = kv.board
    else if (kv.board && boardColumns(t).includes(Number(kv.board))) t.board = Number(kv.board)
    if (kv.lanes) t.lanes = kv.lanes.split('|').map(decodeURIComponent).filter(Boolean)
    if (kv.merge) {
      const ms = kv.merge
        .split(';')
        .map((x) => x.split('.').map(Number))
        .filter((m) => m.length === 4 && m.every((v) => Number.isInteger(v) && v >= -1) && m[1] >= 0)
        .map(([r, c, rs, cs]) => ({ r, c, rs: Math.max(1, rs), cs: Math.max(1, cs) }))
        // (row -1 — the head: its merges span columns only)
        .filter((m) => (m.r >= 0 || m.rs === 1) && m.r + m.rs <= rows.length && m.c + m.cs <= n && m.rs * m.cs > 1)
      // overlapping ones (an edited file): the first one wins
      const ok: Merge[] = []
      for (const m of ms) if (!ok.some((o) => overlaps(o, m))) ok.push(m)
      if (ok.length) t.merges = ok
    }
    if (kv.stamps && kv.keys) t.stamps = parseStamps(t, kv.stamps, kv.keys)
    readStampColumns(t)
  }
  return t
}

const cellText = (c: string) => c.replace(/\r\n?/g, '\n').replace(/\|/g, '\\|').replace(/\n/g, '<br>').trim()
/** A cell as it comes back from the file (its edges trimmed, its line breaks — \n): what a filled table's hash is of. */
const normCell = (c: string) => c.replace(/\r\n?/g, '\n').replace(/<br\s*\/?>/gi, '\n').trim()
/** A table as Markdown, its columns lined up (it reads as a table in any editor). */
export function tableMd(t: TableModel): string {
  const n = t.head.length
  const all = [t.head, ...t.rows].map((r) => r.map(cellText))
  const w = Array.from({ length: n }, (_, i) => Math.max(3, ...all.map((r) => [...(r[i] ?? '')].length)))
  const pad = (s: string, i: number) => alignRule(t.align[i]).pad(s, w[i] - [...s].length)
  const row = (r: string[]) => `| ${r.map((c, i) => pad(c ?? '', i)).join(' | ')} |`
  const sep = `| ${w.map((x, i) => alignRule(t.align[i]).rule(x)).join(' | ')} |`
  const meta = [
    ...(t.name ? [`name=${t.name}`] : []),
    ...(t.widths?.some((x) => x > 0) ? [`widths=${t.widths.slice(0, n).map((x) => Math.round(x)).join(',')}`] : []),
    ...(t.totals?.some((x) => x.c < n) ? [`sums=${totalsMd(t.totals, n)}`] : []),
    ...(t.merges?.length ? [`merge=${t.merges.map((m) => `${m.r}.${m.c}.${m.rs}.${m.cs}`).join(';')}`] : []),
    ...(t.wrap ? ['wrap=1'] : []),
    ...(t.height ? [`h=${t.height}`] : []),
    ...(t.groups?.length ? [`groups=${groupsMd(t.groups)}`] : []),
    ...(typesMd(t.types, n) ? [`types=${typesMd(t.types, n)}`] : []),
    ...columnsMd(t, n),
    ...(t.board === 'columns' || (t.board !== undefined && t.board < n) ? [`board=${t.board}`] : []),
    ...(t.lanes?.length ? [`lanes=${t.lanes.map(encodeURIComponent).join('|')}`] : []),
    ...(t.from ? [`var=${t.from}`, ...(t.filled ? [`fill=${t.filled}`] : []), ...(t.srcHash ? [`src=${t.srcHash}`] : [])] : []),
    ...stampsMd(t),
  ]
  const head = meta.length ? [`<!-- qa:table ${meta.join(' ')} -->`] : []
  return [...head, row(all[0]), sep, ...all.slice(1).map(row)].join('\n')
}
/**
 * A value as a table's head and rows (its cells — text): a list of objects — a row each, every key met a column (in
 * the order met; a key a row lacks — an empty cell); a list of plain values — one column; one object — its keys the
 * columns, one row; a list of lists — as they are; a plain value — one cell. Objects inside cells — as JSON.
 */
export const valueTable = (v: unknown): { head: string[]; rows: string[][] } =>
  valueGrid(v, (x) => normCell(x === null || x === undefined ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x)))
/** A table's content in a few letters (was it edited since it was filled?). */
export function tableHash(t: { head: string[]; rows: string[][] }): string {
  return textHash(JSON.stringify([t.head, t.rows]))
}
/** A text's hash in a few letters (djb2, base 36). */
export function textHash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
/** The word a table's variable is named from. */
export const TABLE_VAR_BASE = 'table'
/** A new table's size, the picker's start (columns, rows the head included). */
export const NEW_TABLE_SIZE = { c: 3, r: 3 } as const
/** An empty table: `cols` columns, `rows` rows the head included. */
export const newTable = (cols: number, rows: number): TableModel => ({
  head: Array.from({ length: cols }, (_, i) => `Столбец ${i + 1}`),
  rows: Array.from({ length: Math.max(1, rows - 1) }, () => Array(cols).fill('')),
  align: Array(cols).fill(undefined),
  stamps: Array.from({ length: Math.max(1, rows - 1) }, () => ({ created: stampText(new Date()), updated: stampText(new Date()) })),
})

// ---------- what the table block does to it: columns, order, chosen cells, filling from a value ----------

/** A column put at `at` (its name «Столбец N»), the widths / totals / merges following; `beside` — the column it is put next to (it joins its groups). */
export function addColumn(t: TableModel, at: number, beside?: number): void {
  t.head.splice(at, 0, `Столбец ${t.head.length + 1}`)
  t.align.splice(at, 0, undefined)
  t.widths?.splice(at, 0, 0)
  typesInsertCol(t, at)
  columnsInsert(t, at)
  groupsInsert(t, at, beside)
  insertColAt(t, at)
}
/** The column `at` deleted (the last one stays); false — nothing done. */
export function removeColumn(t: TableModel, at: number): boolean {
  if (t.head.length <= 1) return false
  // (the merges first: a head merge starting here hands its text to the next column before the head loses it)
  deleteColAt(t, at)
  t.head.splice(at, 1)
  t.align.splice(at, 1)
  t.widths?.splice(at, 1)
  typesDeleteCol(t, at)
  columnsDelete(t, at)
  groupsDelete(t, at)
  return true
}
/** The rows and columns chosen cells touch: a merged cell among them — all it stands over (no rows — the head alone). */
export function touchedBy(t: TableModel, x: CellRange): { rows: number[]; cols: number[] } {
  const b = rangeBounds(x)
  const rows = new Set<number>()
  const cols = new Set<number>()
  for (let r = b.top; r <= b.bottom; r++)
    for (let c = b.left; c <= b.right; c++) {
      const m = coveredBy(t, r, c) ?? t.merges?.find((o) => o.r === r && o.c === c) ?? { r, c, rs: 1, cs: 1 }
      for (let i = 0; i < m.rs; i++) if (m.r + i >= 0) rows.add(m.r + i)
      for (let i = 0; i < m.cs; i++) cols.add(m.c + i)
    }
  const inOrder = (s: Set<number>) => [...s].sort((a, z) => a - z)
  return { rows: inOrder(rows), cols: inOrder(cols) }
}
export function removeRows(t: TableModel, rows: readonly number[]): void {
  for (const r of [...rows].sort((a, z) => z - a)) if (t.rows[r]) deleteRowAt(t, r)
}
/** Several columns deleted; all of them — nothing done (a table has a column). */
export function removeColumns(t: TableModel, cols: readonly number[]): boolean {
  if (cols.length >= t.head.length) return false
  for (const c of [...cols].sort((a, z) => z - a)) removeColumn(t, c)
  return true
}

/** The chosen cells as Excel takes them. */
export function rangeText(t: TableModel, x: CellRange): string {
  const b = rangeBounds(x)
  const rows: string[][] = []
  for (let r = b.top; r <= b.bottom; r++) {
    const cells: string[] = []
    for (let c = b.left; c <= b.right; c++) cells.push(cellAt(t, r, c))
    rows.push(cells)
  }
  return tsvRows(rows)
}
/** The whole table (its head first) as Excel takes it. */
export const tableText = (t: TableModel) => tsvRows([t.head, ...t.rows])
/** The chosen cells emptied (merged ones keep their merge). */
export function clearRange(t: TableModel, x: CellRange): void {
  const b = rangeBounds(x)
  for (let r = b.top; r <= b.bottom; r++)
    for (let c = b.left; c <= b.right; c++) writeCell(t, r, c, '')
}
/**
 * Filled from a value («Из переменной»): its columns and rows; the alignment and widths kept while the columns are
 * as many; totals beyond the columns, merges dropped; what was filled (and the value's key) remembered.
 */
export function fillFromValue(t: TableModel, value: unknown, sourceKey: string | undefined): void {
  keepingStamps(t, () => putValue(t, value))
  t.filled = tableHash(t)
  t.srcHash = sourceKey === undefined ? undefined : textHash(sourceKey)
}
function putValue(t: TableModel, value: unknown): void {
  const vt = valueTable(value)
  const same = vt.head.length === t.head.length
  t.head = vt.head
  t.rows = vt.rows.length ? vt.rows : [vt.head.map(() => '')]
  t.align = same ? t.align : vt.head.map(() => undefined)
  if (!same) ((t.widths = undefined), (t.types = undefined), (t.board = t.board === 'columns' ? t.board : undefined), (t.lanes = undefined), (t.valign = undefined), (t.hidden = undefined), (t.groups = undefined))
  totalsFitted(t, vt.head.length)
  t.merges = undefined
}
