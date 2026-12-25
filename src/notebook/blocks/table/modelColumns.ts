/**
 * A table's columns' own look, kept in its settings comment: where the text stands in a cell's height
 * (`valign=,middle`), the columns hidden (`hide=1,3` — their cells shown as dots here, never read by the AI).
 */
import { parseHiddenColumns } from '../../../shared/notebook/hiddenColumns'
import type { TableModel } from './model'
import { coveredBy } from './modelMerges'

export const VALIGNS = ['top', 'middle', 'bottom'] as const
export type VAlign = (typeof VALIGNS)[number]
const isVAlign = (s: string): s is VAlign => (VALIGNS as readonly string[]).includes(s)

/** `valign=` read: a place per column (empty or unknown — not set). */
export function parseVAligns(s: string, n: number): Array<VAlign | undefined> | undefined {
  const vs = s.split(',').map((x) => (isVAlign(x) ? x : undefined))
  const out = Array.from({ length: n }, (_, i) => vs[i])
  return out.some(Boolean) ? out : undefined
}
/** `hide=` read: whether each column is hidden. */
export function parseHidden(s: string, n: number): boolean[] | undefined {
  const cols = parseHiddenColumns(s)
  const out = Array.from({ length: n }, (_, i) => cols.includes(i))
  return out.some(Boolean) ? out : undefined
}
/** The settings comment's words for them. */
export function columnsMd(t: TableModel, n: number): string[] {
  const vs = t.valign?.slice(0, n) ?? []
  const hidden = hiddenColumns(t).filter((c) => c < n)
  return [...(vs.some(Boolean) ? [`valign=${vs.map((v) => v ?? '').join(',')}`] : []), ...(hidden.length ? [`hide=${hidden.join(',')}`] : [])]
}

/** Where a cell's text stands: as its column is set; not set — a merged cell's in the middle, the others' on top. */
export const cellVAlign = (t: TableModel, c: number, merged: boolean): VAlign => t.valign?.[c] ?? (merged ? 'middle' : 'top')
/** The column's place as its menu marks it (not set — what its cells show: with merged ones, theirs). */
export const columnVAlign = (t: TableModel, c: number): VAlign => cellVAlign(t, c, !!t.merges?.some((m) => m.r >= 0 && m.c === c))
export function setVAlign(t: TableModel, c: number, v: VAlign): void {
  t.valign = Array.from({ length: t.head.length }, (_, i) => (i === c ? v : t.valign?.[i]))
}

export const isHiddenColumn = (t: TableModel, c: number): boolean => !!t.hidden?.[c]
export const hiddenColumns = (t: TableModel): number[] => t.head.map((_, c) => c).filter((c) => isHiddenColumn(t, c))
/** A body cell is hidden (under a merge — as the merge's own cell is). */
export const isHiddenCell = (t: TableModel, r: number, c: number): boolean => isHiddenColumn(t, coveredBy(t, r, c)?.c ?? c)
/** A column hidden, or shown again. */
export function toggleHidden(t: TableModel, c: number): void {
  const hs = t.head.map((_, i) => (i === c ? !isHiddenColumn(t, i) : isHiddenColumn(t, i)))
  t.hidden = hs.some(Boolean) ? hs : undefined
}

/** A column put at `at`: the others keep theirs. */
export function columnsInsert(t: TableModel, at: number): void {
  t.valign?.splice(at, 0, undefined)
  t.hidden?.splice(at, 0, false)
}
/** The column `at` deleted. */
export function columnsDelete(t: TableModel, at: number): void {
  t.valign?.splice(at, 1)
  t.hidden?.splice(at, 1)
  if (!t.hidden?.some(Boolean)) t.hidden = undefined
}
/** Fitted to `n` columns: the ones still there keep theirs. */
export function columnsFit(t: TableModel, n: number): void {
  if (t.valign) t.valign = Array.from({ length: n }, (_, i) => t.valign?.[i])
  if (t.hidden) t.hidden = Array.from({ length: n }, (_, i) => !!t.hidden?.[i])
}
