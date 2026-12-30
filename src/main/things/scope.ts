import { emojiKey } from '../../shared/emoji'
import { GRAPH_NODE_KINDS, type GraphNodeKind } from '../../shared/notebook/graph'
import type { FeatureGraph } from '../../shared/things/feature'
import { splitThingId, type ThingId } from '../../shared/things/thing'
import { isThingKind, THING_KINDS, thingKind } from '../../shared/things/things'
import { stepFrom } from '../../shared/things/walk'
import type { GraphView } from './graphView'

/** As many things tied to one are looked at (the search is held to them: none may be missed). */
export const HELD_MAX = 5000
/** `kind:note` — only things of the kind. */
const KIND = 'kind'
/** A function's node in the index: what notes having it lead to. */
const FEATURE = 'feature'
/** A node's name as the index has it (lower case but for these). */
const NODE_NAME: Partial<Record<GraphNodeKind, (name: string) => string>> = {
  jira: (n) => n.toUpperCase(),
  emoji: emojiKey,
  chat: (n) => n,
  event: (n) => n,
  http: (n) => n,
  // (a component's kind is written as it is: loopEnd)
  feature: (n) => n,
  tag: (n) => n.replace(/^#/, '').toLowerCase(),
}
const isNodeKind = (kind: string): kind is GraphNodeKind => (GRAPH_NODE_KINDS as readonly string[]).includes(kind)

/** What one value of `within` lets through: these things (with how strongly tied), every thing of these kinds, these functions. */
interface Held {
  ids: ReadonlyMap<ThingId, number>
  kinds: readonly string[]
  features: ReadonlySet<string>
}
const NOTHING: Held = { ids: new Map(), kinds: [], features: new Set() }

/** What a search is held to (`within`): what every value named lets through; none named — everything. */
export class Scope {
  /** `own` — the things named themselves that every other value lets through: their own text is searched. */
  constructor(
    private held: readonly Held[] = [],
    readonly own: readonly ThingId[] = [],
  ) {}

  get open(): boolean {
    return !this.held.length
  }
  has(id: ThingId): boolean {
    const { kind } = splitThingId(id)
    return this.held.every((h) => h.ids.has(id) || h.kinds.includes(kind))
  }
  /** How strongly it is tied to what was named. */
  weight(id: ThingId): number {
    return this.held.reduce((sum, h) => sum + (h.ids.get(id) ?? 0), 0)
  }
  /** The things named one by one (each to be checked with `has`). */
  get ids(): ThingId[] {
    return [...new Set(this.held.flatMap((h) => [...h.ids.keys()]))]
  }
  /** The kinds let through whole (undefined — all of them). */
  get kinds(): readonly string[] | undefined {
    return this.open ? undefined : THING_KINDS.map((k) => k.id).filter((k) => this.held.every((h) => h.kinds.includes(k)))
  }
  /** The functions let through (undefined — all of them). */
  get features(): ReadonlySet<string> | undefined {
    if (this.open) return undefined
    const [first, ...rest] = this.held
    return new Set([...first.features].filter((id) => rest.every((h) => h.features.has(id))))
  }
}

const having = (id: string, view: GraphView): Array<[ThingId, number]> => view.holders({ kind: FEATURE, name: id }, HELD_MAX).map((x) => [x, 1])

/** A function: the notes having it or what it goes with; the things that live in it and in its parts; the functions near it, all its parts. */
function ofFeature(id: string, view: GraphView, graph: FeatureGraph): Held {
  const near = graph.near(id)
  const parts = graph.partsOf(id)
  const goesWith = [...near].filter((x) => graph.get(x)?.home !== id && graph.get(id)?.home !== x)
  return { ids: new Map([id, ...goesWith].flatMap((x) => having(x, view))), kinds: THING_KINDS.filter((k) => k.home === id || parts.has(k.home)).map((k) => k.id), features: new Set([...near, ...parts]) }
}
/** A thing: what is tied to it; the functions it has, the one it lives in. */
function ofThing(id: ThingId, view: GraphView): Held {
  // (a thing not known here — a task long done — is still linked to)
  if (view.closed && !view.thing(id)) return NOTHING
  const { home } = thingKind(splitThingId(id).kind)
  const has = view.edges(id).filter((e) => e.node.kind === FEATURE)
  return { ids: new Map([...stepFrom(id, view, HELD_MAX)].map(([x, t]) => [x, t.score])), kinds: [], features: new Set([...has.map((e) => e.node.name), home]) }
}

/** What a value of `within` lets through. */
function heldTo(value: string, view: GraphView, graph: FeatureGraph): Held {
  const { kind, key } = splitThingId(value)
  if (kind === FEATURE && graph.get(key)) return ofFeature(key, view, graph)
  if (graph.get(value)) return ofFeature(value, view, graph)
  if (key && isThingKind(kind)) return ofThing(value, view)
  if (key && isNodeKind(kind)) return { ...NOTHING, ids: new Map(view.holders({ kind, name: (NODE_NAME[kind] ?? ((n: string) => n.toLowerCase()))(key) }, HELD_MAX).map((id) => [id, 1])) }
  throw new Error(`within: «${value}» — не объект (task:ABC-12), не вид (kind:note), не функция (block:http, section:http) и не узел (tag:…, endpoint:/…, host:…, table:…)`)
}

export function scopeOf(within: readonly string[], view: GraphView, graph: FeatureGraph): Scope {
  const values = [...new Set(within.map((v) => v.trim()))].map((value) => ({ value, ...splitThingId(value) }))
  // (several kinds — things of any of them)
  const kinds = values.filter((v) => v.kind === KIND).map(({ key }) => {
    if (!isThingKind(key)) throw new Error(`within: вида «${key}» нет; есть: ${THING_KINDS.map((k) => k.id).join(', ')}`)
    return key
  })
  const held = values.filter((v) => v.kind !== KIND).map(({ value }) => ({ value, by: heldTo(value, view, graph) }))
  const all: Held[] = [...(kinds.length ? [{ ...NOTHING, kinds }] : []), ...held.map((h) => h.by)]
  const own = held.filter((h) => view.files.has(h.value) && new Scope(all.filter((x) => x !== h.by)).has(h.value))
  return new Scope(all, own.map((h) => h.value))
}
