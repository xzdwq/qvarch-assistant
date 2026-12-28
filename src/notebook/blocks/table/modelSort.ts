/**
 * A table's rows sorted by a column, its merged cells kept whole (as a query's ORDER BY with groups): rows held
 * together by a merge move as one group, and are sorted inside it. A group stands by its first value in the order
 * asked — the least one, or the greatest for the reverse.
 */
import type { Merge, TableModel } from './model'
import { cellAt, coveredBy } from './modelMerges'
import { rowStamps } from './modelStamps'
import { cellNumber } from './modelTotals'

/** Rows [from, to). */
interface Band {
  from: number
  to: number
}
type Compare = (a: string, b: string) => number

/** Numbers as numbers, the rest as text. */
function compareCells(a: string, b: string): number {
  const x = cellNumber(a)
  const y = cellNumber(b)
  return x !== undefined && y !== undefined ? x - y : a.localeCompare(b, 'ru', { numeric: true })
}

/** The band cut into the groups its merges hold together (a row under none — a group of its own). */
function groupsOf(b: Band, merges: readonly Merge[]): Band[] {
  const out: Band[] = []
  for (let from = b.from; from < b.to; ) {
    let to = from + 1
    for (let r = from; r < to; r++) for (const m of merges) if (m.r <= r && r < m.r + m.rs) to = Math.max(to, m.r + m.rs)
    out.push({ from, to })
    from = to
  }
  return out
}

/** The band's rows in their new order. */
function sortBand(b: Band, merges: readonly Merge[], valueOf: (r: number) => string, cmp: Compare): number[] {
  // (a merge over the whole band stays over it whatever the order inside)
  const inner = merges.filter((m) => m.r >= b.from && m.r + m.rs <= b.to && m.rs < b.to - b.from)
  const groups = groupsOf(b, inner)
  const rows = Array.from({ length: b.to - b.from }, (_, i) => b.from + i)
  // (merges overlapping like bricks: no order inside keeps them all)
  if (groups.length < 2) return rows
  return groups
    .map((g) => ({ rows: g.to - g.from > 1 ? sortBand(g, inner, valueOf, cmp) : [g.from], key: rows.slice(g.from - b.from, g.to - b.from).map(valueOf).reduce((a, x) => (cmp(x, a) < 0 ? x : a)) }))
    .sort((x, y) => cmp(x.key, y.key))
    .flatMap((g) => g.rows)
}

export function sortRowsBy(t: TableModel, c: number, dir: 1 | -1): void {
  const merges = (t.merges ?? []).filter((m) => m.r >= 0)
  const valueOf = (r: number): string => {
    const m = coveredBy(t, r, c)
    return m ? cellAt(t, m.r, m.c) : cellAt(t, r, c)
  }
  const order = sortBand({ from: 0, to: t.rows.length }, merges.filter((m) => m.rs > 1), valueOf, (a, b) => dir * compareCells(a, b))
  const placeOf = new Map(order.map((r, i) => [r, i]))
  const texts = merges.map((m) => t.rows[m.r][m.c])
  const rows = order.map((r) => t.rows[r])
  const moved = merges.map((m) => ({ ...m, r: Math.min(...Array.from({ length: m.rs }, (_, i) => placeOf.get(m.r + i)!)) }))
  // a merge's text is its first row's: with another row first now, it goes there
  merges.forEach((m) => (t.rows[m.r][m.c] = ''))
  moved.forEach((m, i) => (rows[m.r][m.c] = texts[i]))
  const stamps = rowStamps(t)
  t.stamps = order.map((r) => stamps[r])
  t.rows = rows
  if (t.merges) t.merges = [...t.merges.filter((m) => m.r < 0), ...moved]
}
