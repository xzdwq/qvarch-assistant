/**
 * A table's columns joined under common heads, any levels deep. The Markdown head stays one row (the columns' own);
 * the groups are kept in the settings comment: `groups=0.3.Plan;0.2.Draft` — first column, columns, title. Each is a run
 * of columns, one inside another or apart; the list goes from the outer ones to the inner.
 */
import type { TableModel } from './model'

export interface ColumnGroup {
  c: number
  cs: number
  title: string
}
const end = (g: ColumnGroup) => g.c + g.cs
const holds = (g: ColumnGroup, c: number) => c >= g.c && c < end(g)
/** `b` stands whole inside `a` (or takes the same columns). */
const within = (a: ColumnGroup, b: ColumnGroup) => b.c >= a.c && end(b) <= end(a)
const apart = (a: ColumnGroup, b: ColumnGroup) => end(a) <= b.c || end(b) <= a.c

/** Outer groups first; the ones over the same columns keep their order (the first — the outer). */
const inOrder = (gs: ColumnGroup[]): ColumnGroup[] | undefined => {
  const kept = gs.filter((g) => g.cs > 0)
  return kept.length ? [...kept].sort((a, b) => a.c - b.c || b.cs - a.cs) : undefined
}

// ---------- in the settings comment ----------
export function parseGroups(s: string, n: number): ColumnGroup[] | undefined {
  const out: ColumnGroup[] = []
  for (const part of s.split(';')) {
    const m = /^(\d+)\.(\d+)\.(.*)$/.exec(part)
    if (!m) continue
    const g = { c: Number(m[1]), cs: Number(m[2]), title: titleOf(m[3]) }
    // (an edited file: one out of the table, or crossing another — left out)
    if (g.cs > 0 && end(g) <= n && out.every((o) => apart(o, g) || within(o, g) || within(g, o))) out.push(g)
  }
  return inOrder(out)
}
function titleOf(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
export const groupsMd = (gs: readonly ColumnGroup[]): string => gs.map((g) => `${g.c}.${g.cs}.${encodeURIComponent(g.title)}`).join(';')

// ---------- the head's rows ----------
/** A cell of the head: a group over its columns, a column's own (down to the last row), or a blank over a merged head. */
export type HeadCell = { kind: 'group'; c: number; cs: number; rs: 1; group: number } | { kind: 'col'; c: number; cs: number; rs: number } | { kind: 'gap'; c: number; cs: 1; rs: number }

const depthOf = (t: TableModel, c: number) => (t.groups ?? []).filter((g) => holds(g, c)).length
/** How many groups stand over a group. */
const levelOf = (gs: readonly ColumnGroup[], i: number) => gs.filter((g, j) => j < i && within(g, gs[i])).length

/** The head's rows, top to bottom (no groups — one row, the columns). */
export function headRows(t: TableModel): HeadCell[][] {
  const gs = t.groups ?? []
  const depth = t.head.map((_, c) => depthOf(t, c))
  const last = Math.max(0, ...depth)
  const rows: HeadCell[][] = Array.from({ length: last + 1 }, () => [])
  gs.forEach((g, i) => rows[levelOf(gs, i)].push({ kind: 'group', c: g.c, cs: g.cs, rs: 1, group: i }))
  for (let c = 0; c < t.head.length; ) {
    const cs = t.merges?.find((m) => m.r === -1 && m.c === c)?.cs ?? 1
    const cols = Array.from({ length: cs }, (_, i) => c + i)
    // (a merged head over columns of different levels: it stands under the deepest, blanks fill the rest)
    const row = Math.max(...cols.map((x) => depth[x]))
    rows[row].push({ kind: 'col', c, cs, rs: last - row + 1 })
    for (const x of cols) if (depth[x] < row) rows[depth[x]].push({ kind: 'gap', c: x, cs: 1, rs: row - depth[x] })
    c += cs
  }
  return rows.map((r) => r.sort((a, b) => a.c - b.c))
}

// ---------- made, named, taken away ----------
/** The group a column stands right in (none — in no group), its place in the list. */
export const groupOf = (t: TableModel, c: number): number | undefined => {
  const i = (t.groups ?? []).findLastIndex((g) => holds(g, c))
  return i < 0 ? undefined : i
}
/** The group right over a group. */
export const groupOver = (t: TableModel, i: number): number | undefined => {
  const gs = t.groups ?? []
  const over = gs.findLastIndex((g, j) => j < i && within(g, gs[i]))
  return over < 0 ? undefined : over
}
/** Columns put under a new common head, the groups they reach into taken whole. */
export function groupColumns(t: TableModel, from: number, to: number, title: string): void {
  const g: ColumnGroup = { c: Math.min(from, to), cs: Math.abs(to - from) + 1, title }
  for (let grown = true; grown; ) {
    grown = false
    for (const o of t.groups ?? []) {
      if (apart(o, g) || within(o, g) || within(g, o)) continue
      const c = Math.min(o.c, g.c)
      g.cs = Math.max(end(o), end(g)) - c
      g.c = c
      grown = true
    }
  }
  t.groups = inOrder([...(t.groups ?? []), g])
}
/** A new head over a whole group. */
export function wrapGroup(t: TableModel, i: number, title: string): void {
  const gs = [...(t.groups ?? [])]
  gs.splice(i, 0, { ...gs[i], title })
  t.groups = inOrder(gs)
}
/** A group's head taken away, its columns stay. */
export function ungroup(t: TableModel, i: number): void {
  t.groups = inOrder((t.groups ?? []).filter((_, j) => j !== i))
}
export function renameGroup(t: TableModel, i: number, title: string): void {
  t.groups = t.groups?.map((g, j) => (j === i ? { ...g, title } : g))
}

// ---------- the columns put and deleted ----------
/** A column put at `at` next to the column `beside`: it joins the groups that one is in (none given — only those it falls inside). */
export function groupsInsert(t: TableModel, at: number, beside?: number): void {
  t.groups = t.groups?.map((g) => {
    const inside = at > g.c && at < end(g)
    if (inside || (beside !== undefined && holds(g, beside))) return { ...g, cs: g.cs + 1 }
    return g.c >= at ? { ...g, c: g.c + 1 } : g
  })
}
/** The column `at` deleted; a group left with none goes. */
export function groupsDelete(t: TableModel, at: number): void {
  t.groups = inOrder((t.groups ?? []).map((g) => (holds(g, at) ? { ...g, cs: g.cs - 1 } : g.c > at ? { ...g, c: g.c - 1 } : g)))
}
/** Only what stands over the first `n` columns. */
export function groupsFit(t: TableModel, n: number): void {
  t.groups = inOrder((t.groups ?? []).filter((g) => g.c < n).map((g) => ({ ...g, cs: Math.min(g.cs, n - g.c) })))
}
