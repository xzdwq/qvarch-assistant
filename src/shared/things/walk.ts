import { NODE_KIND, type GraphNodeKind } from '../notebook/graph'
import { splitThingId, type GraphNode, type ThingId } from './thing'
import { isThingKind, thingKind } from './things'

/**
 * The walk over the things' ties: a thing → a node (a task, an address, a tag…) → another thing with it, or the thing
 * the node is itself; two such steps at most. Pure: where the things are kept is given by functions.
 */

/** A thing's edge as the walk needs it. */
export interface WalkEdge {
  node: GraphNode
  label: string
}
export interface WalkGraph {
  /** A thing there is and may be shown (none — it is neither shown nor a way to others). */
  thing(id: ThingId): { title: string; words: string; at: number } | undefined
  edges(id: ThingId): readonly WalkEdge[]
  /** The nodes the thing itself is: an edge to one leads to it. */
  nodes(id: ThingId): readonly GraphNode[]
  thingOf(node: GraphNode): ThingId | undefined
  /** Who has an edge to the node, at most `limit` of a store (`newest` — the newest of them). */
  holders(node: GraphNode, limit: number, newest?: boolean): readonly ThingId[]
}
/** A thing tied to another: how, how strongly. */
export interface Walked {
  id: ThingId
  why: string
  score: number
}

/** A link to the thing itself weighs as in the notes' «Связи». */
const LINK_WEIGHT = 3
/** A tie through another thing says less. */
const SECOND_STEP = 0.5
/** What more things than this have (a site, a common tag) ties nothing. */
const POPULAR = 50
/** The references to the thing asked about: this many are looked at. */
const REFERENCES_MAX = 200
/** A thing's nodes followed, the weightiest first (a generated note has thousands). */
const NODES_MAX = 60
/** The ties given; of one kind; the ones followed further. */
const TIES_MAX = 40
const KIND_MAX = 15
const FOLLOWED_MAX = 25

/** What two things sharing a node have in common, in words. */
const SHARED: Record<GraphNodeKind, string> = {
  note: 'общая ссылка на заметку',
  doc: 'общая ссылка на заметку',
  tag: 'общий тег',
  heading: 'одинаковый раздел',
  table: 'общая таблица',
  endpoint: 'общий адрес',
  host: 'общий сайт',
  jira: 'общая задача',
  event: 'общее событие',
  prop: 'общее свойство',
  feature: 'одинаковый блок',
  emoji: 'одинаковый эмодзи',
  http: 'общий HTTP-запрос',
  chat: 'общий чат',
}

/** Adds a tie, the stronger of two kept. */
function keep(to: Map<ThingId, Walked>, t: Walked): void {
  const was = to.get(t.id)
  if (!was || was.score < t.score) to.set(t.id, t)
}
const orderOf = (id: ThingId): number => {
  const { kind } = splitThingId(id)
  return isThingKind(kind) ? thingKind(kind).order : Infinity
}
/** The strongest first (then by kind, the newest), no kind crowding the others out. */
function strongest(ties: Iterable<Walked>, g: WalkGraph, max: number): Walked[] {
  const of = new Map<string, number>()
  return [...ties]
    .map((t) => ({ t, at: g.thing(t.id)?.at ?? 0 }))
    .sort((a, b) => b.t.score - a.t.score || orderOf(a.t.id) - orderOf(b.t.id) || b.at - a.at || a.t.id.localeCompare(b.t.id))
    .map(({ t }) => t)
    .filter((t) => {
      const { kind } = splitThingId(t.id)
      const n = (of.get(kind) ?? 0) + 1
      of.set(kind, n)
      return n <= KIND_MAX
    })
    .slice(0, max)
}

/**
 * One step from a thing: what links to it, what it links to, what has the same as it. `references` — how many links
 * to it are looked at (undefined — as of any node: linked to by too many, it is no way on).
 */
export function stepFrom(id: ThingId, g: WalkGraph, references?: number): Map<ThingId, Walked> {
  const out = new Map<ThingId, Walked>()
  const add = (to: ThingId, why: string, score: number) => {
    if (to !== id && g.thing(to)) keep(out, { id: to, why, score })
  }
  for (const node of g.nodes(id)) {
    // (the newest are asked for only where some may be left out: it costs more)
    const from = g.holders(node, references ?? POPULAR + 1, references !== undefined)
    if (references === undefined && from.length > POPULAR) continue
    for (const x of from) add(x, 'ссылается сюда', LINK_WEIGHT)
  }
  const edges = [...g.edges(id)].filter((e) => NODE_KIND[e.node.kind].weight > 0).sort((a, b) => NODE_KIND[b.node.kind].weight - NODE_KIND[a.node.kind].weight)
  for (const { node, label } of edges.slice(0, NODES_MAX)) {
    const target = g.thingOf(node)
    if (target) add(target, 'ссылка отсюда', LINK_WEIGHT)
    const same = g.holders(node, POPULAR + 1)
    if (same.length > POPULAR) continue
    for (const x of same) add(x, `${SHARED[node.kind]} ${label}`, NODE_KIND[node.kind].weight / Math.log2(1 + same.length))
  }
  return out
}

/** What a thing is tied to, the strongest first: its own ties, and the ones through them. */
export function walkTies(from: ThingId, g: WalkGraph): Walked[] {
  if (!g.thing(from)) return []
  const near = stepFrom(from, g, REFERENCES_MAX)
  const all = new Map(near)
  for (const via of strongest(near.values(), g, FOLLOWED_MAX)) {
    const { kind } = splitThingId(via.id)
    const why = `через ${thingKind(kind).through} «${g.thing(via.id)?.title ?? ''}»`
    // (a way is as strong as its weakest part)
    for (const next of stepFrom(via.id, g).values()) if (next.id !== from) keep(all, { id: next.id, why, score: Math.min(via.score, next.score) * SECOND_STEP })
  }
  return strongest(all.values(), g, TIES_MAX).map((t) => ({ ...t, score: Math.round(t.score * 100) / 100 }))
}
