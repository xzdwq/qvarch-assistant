/**
 * A table's columns and rows put in another order. A column goes next to another column (into its group) or next to a
 * whole group; a group goes with all its columns. What merged cells hold together moves together, and an order that
 * would tear a merge apart is never given. The order is worked out first (`columnMove`) — shown while dragged — and
 * put into the table only when let go.
 */
import type { Merge, TableModel } from './model'
import { groupOf, groupOver, type ColumnGroup } from './modelGroups'
import { rowStamps } from './modelStamps'

export type Side = 'before' | 'after'
/** What is moved, or what it is put next to: a column, or a group by its place in the list. */
export type HeadPart = { kind: 'col'; c: number } | { kind: 'group'; group: number }
export interface MoveTarget {
  part: HeadPart
  side: Side
}
/** The new order: the columns' old places in it, the groups over them and theirs. */
export interface ColumnMove {
  order: number[]
  groups: ColumnGroup[] | undefined
  groupOrder: number[]
}

// ---------- merged cells kept whole ----------
/** Does a run of `span` lines from `from` stay together, in its order (`place` — where each line is now)? */
const staysWhole = (from: number, span: number, place: readonly number[]) => Array.from({ length: span }, (_, i) => place[from + i]).every((p, i, ps) => p === ps[0] + i)
/** Where each old line stands in the new order. */
function placesOf(order: readonly number[]): number[] {
  const place: number[] = []
  order.forEach((old, i) => (place[old] = i))
  return place
}
/** The columns (first, last) merged cells hold together with column `c`. */
export function joinedColumns(t: TableModel, c: number): { from: number; to: number } {
  return joined((t.merges ?? []).map((m) => ({ at: m.c, span: m.cs })), c)
}
/** The lines (first, last) the spans hold together with `at`. */
export function joined(spans: ReadonlyArray<{ at: number; span: number }>, at: number): { from: number; to: number } {
  let from = at
  let to = at
  for (let grown = true; grown; ) {
    grown = false
    for (const s of spans) {
      const last = s.at + s.span - 1
      if (s.span < 2 || last < from || s.at > to || (s.at >= from && last <= to)) continue
      from = Math.min(from, s.at)
      to = Math.max(to, last)
      grown = true
    }
  }
  return { from, to }
}

// ---------- the head as a tree ----------
type HeadNode = { kind: 'col'; c: number } | { kind: 'group'; group: number; nodes: HeadNode[] }
function treeOf(gs: readonly ColumnGroup[], from: number, to: number, after: number): HeadNode[] {
  const out: HeadNode[] = []
  for (let c = from; c < to; ) {
    const group = gs.findIndex((g, i) => i > after && g.c === c && g.c + g.cs <= to)
    if (group < 0) out.push({ kind: 'col', c: c++ })
    else {
      out.push({ kind: 'group', group, nodes: treeOf(gs, c, c + gs[group].cs, group) })
      c += gs[group].cs
    }
  }
  return out
}
const samePart = (n: HeadNode, p: HeadPart) => (n.kind === 'col' ? p.kind === 'col' && n.c === p.c : p.kind === 'group' && n.group === p.group)
/** The parts taken out of the tree (a group left empty goes too). */
function without(nodes: HeadNode[], taken: (n: HeadNode) => boolean): HeadNode[] {
  return nodes.flatMap((n): HeadNode[] => {
    if (taken(n)) return []
    if (n.kind === 'col') return [n]
    const inner = without(n.nodes, taken)
    return inner.length ? [{ ...n, nodes: inner }] : []
  })
}
/** The parts put next to one of the tree's; undefined — it is not there. */
function putBeside(nodes: HeadNode[], target: MoveTarget, put: HeadNode[]): HeadNode[] | undefined {
  const i = nodes.findIndex((n) => samePart(n, target.part))
  if (i >= 0) return nodes.toSpliced(target.side === 'before' ? i : i + 1, 0, ...put)
  for (const [j, n] of nodes.entries()) {
    const inner = n.kind === 'group' ? putBeside(n.nodes, target, put) : undefined
    if (inner && n.kind === 'group') return nodes.with(j, { ...n, nodes: inner })
  }
  return undefined
}
/** The tree as the columns' order and the groups over them. */
function flatten(nodes: HeadNode[], gs: readonly ColumnGroup[]): ColumnMove {
  const order: number[] = []
  const groups: ColumnGroup[] = []
  const groupOrder: number[] = []
  const walk = (list: HeadNode[]): void => {
    for (const n of list) {
      if (n.kind === 'col') {
        order.push(n.c)
        continue
      }
      const g = { c: order.length, cs: 0, title: gs[n.group].title }
      groups.push(g)
      groupOrder.push(n.group)
      walk(n.nodes)
      g.cs = order.length - g.c
    }
  }
  walk(nodes)
  return { order, groups: groups.length ? groups : undefined, groupOrder }
}

// ---------- the columns moved ----------
/** The order with a column or a group put next to another; undefined — it cannot stand there. */
export function columnMove(t: TableModel, source: HeadPart, target: MoveTarget): ColumnMove | undefined {
  const gs = t.groups ?? []
  const tree = treeOf(gs, 0, t.head.length, -1)
  const run = source.kind === 'col' ? joinedColumns(t, source.c) : undefined
  const put: HeadNode[] = run ? Array.from({ length: run.to - run.from + 1 }, (_, i) => ({ kind: 'col', c: run.from + i })) : [{ ...findNode(tree, source)! }]
  const old = (n: HeadNode) => !put.includes(n) && (run ? n.kind === 'col' && n.c >= run.from && n.c <= run.to : samePart(n, source))
  // (next to a merged column — at the merge's edge)
  const at = target.part.kind === 'col' ? joinedColumns(t, target.part.c) : undefined
  const edge: MoveTarget = at ? { part: { kind: 'col', c: target.side === 'before' ? at.from : at.to }, side: target.side } : target
  // (put first, the old ones taken out after: a group emptied by the move is still there to stand next to)
  const next = putBeside(tree, edge, put)
  if (!next) return undefined
  const move = flatten(without(next, old), gs)
  // (next to a part of itself: it went with the old one)
  if (move.order.length !== t.head.length) return undefined
  const place = placesOf(move.order)
  return (t.merges ?? []).every((m) => staysWhole(m.c, m.cs, place)) ? move : undefined
}
function findNode(nodes: HeadNode[], p: HeadPart): HeadNode | undefined {
  for (const n of nodes) {
    const found = samePart(n, p) ? n : n.kind === 'group' ? findNode(n.nodes, p) : undefined
    if (found) return found
  }
  return undefined
}
/** Does the move change nothing? */
export function isSameOrder(t: TableModel, m: ColumnMove): boolean {
  const gs = t.groups ?? []
  return m.order.every((c, i) => c === i) && gs.length === (m.groups?.length ?? 0) && gs.every((g, i) => g.c === m.groups![i].c && g.cs === m.groups![i].cs)
}
/** Where a step left (-1) or right (1) puts a column or a group: past its neighbour; at its group's edge — out of the group. */
export function stepTarget(t: TableModel, source: HeadPart, dir: 1 | -1): MoveTarget | undefined {
  const side: Side = dir < 0 ? 'before' : 'after'
  const own = source.kind === 'col' ? joinedColumns(t, source.c) : { from: t.groups![source.group].c, to: t.groups![source.group].c + t.groups![source.group].cs - 1 }
  const parent = source.kind === 'col' ? groupOf(t, source.c) : groupOver(t, source.group)
  const next = dir < 0 ? own.from - 1 : own.to + 1
  const area = parent === undefined ? { c: 0, cs: t.head.length } : t.groups![parent]
  if (next < area.c || next >= area.c + area.cs) return parent === undefined ? undefined : { part: { kind: 'group', group: parent }, side }
  // the neighbour: the outermost group there that is inside the same parent, else the column
  let part: HeadPart = { kind: 'col', c: next }
  for (let g = groupOf(t, next); g !== undefined && g !== parent; g = groupOver(t, g)) part = { kind: 'group', group: g }
  return { part, side }
}
/** The table's columns in the new order: every setting a column has goes with it (what is not of the columns — not here). */
export function withColumnMove(t: TableModel, m: ColumnMove): TableModel {
  const place = placesOf(m.order)
  const pick = <T>(xs: T[] | undefined) => xs && m.order.map((c) => xs[c])
  return {
    ...t,
    head: pick(t.head)!,
    rows: t.rows.map((r) => pick(r)!),
    align: pick(t.align)!,
    valign: pick(t.valign),
    hidden: pick(t.hidden),
    widths: pick(t.widths),
    types: pick(t.types),
    totals: t.totals?.map((x) => ({ ...x, c: place[x.c] })).sort((a, b) => a.c - b.c),
    merges: t.merges?.map((x) => ({ ...x, c: place[x.c] })),
    board: typeof t.board === 'number' ? place[t.board] : t.board,
    groups: m.groups,
  }
}
export const moveColumns = (t: TableModel, m: ColumnMove): void => void Object.assign(t, withColumnMove(t, m))

// ---------- the rows moved ----------
/** The rows put in another order (their old places in it); false — it would tear a merged cell, nothing done. */
export function reorderRows(t: TableModel, order: readonly number[]): boolean {
  const place = placesOf(order)
  const body = (m: Merge) => m.r >= 0
  if (!(t.merges ?? []).filter(body).every((m) => staysWhole(m.r, m.rs, place))) return false
  const stamps = rowStamps(t)
  t.stamps = order.map((r) => stamps[r])
  t.rows = order.map((r) => t.rows[r])
  t.merges = t.merges?.map((m) => (body(m) ? { ...m, r: place[m.r] } : m))
  return true
}
