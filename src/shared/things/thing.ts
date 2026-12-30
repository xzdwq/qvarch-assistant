import type { GraphEdge, GraphNodeKind } from '../notebook/graph'
import type { FeatureHit } from './feature'

/**
 * The app's things — what the app-wide search finds and ties together: notes, tasks, time blocks, requests… A kind is a
 * module: `things/<kind>/thing.ts` gives `thing` (what it is); how its data is read — `main/things/<kind>.ts`.
 */

/** `<kind>:<key>` — a kind's own key of it (a note's path, a task's key…). */
export type ThingId = string

/** A node of the graph: what edges lead to. */
export interface GraphNode {
  kind: GraphNodeKind
  name: string
}

export interface ThingKind {
  /** Its group's place among equally good ones. */
  order: number
  title: string
  /** Its group's title. */
  many: string
  /** The words the kind is looked for by, Russian and English. */
  words: readonly string[]
  /** The feature such things live in (`section:http`): held to it, or to what it is a part of, the search gives them. */
  home: string
  icon: string
  /** «через …» — how a tie that goes through one is told. */
  through: string
  /** Such things are the notebook's files of this extension (their ties — the notes' graph); none — they have a source. */
  file?: string
  /** Its text is read by lines: held to one, the search gives the places in it. */
  lines?: true
  /** What it is, for the AI. */
  about: string
  /** The node such a thing is: an edge to that node leads to it. */
  node(key: string): GraphNode
}

/** A thing as its source gives it. */
export interface Thing {
  id: ThingId
  title: string
  /** More words it is found by (nothing secret: they are kept and shown to the AI). */
  words: string
  /** When it was changed or happens, ms (0 — unknown). */
  at: number
  edges: GraphEdge[]
}

export const thingId = (kind: string, key: string): ThingId => `${kind}:${key}`
export function splitThingId(id: ThingId): { kind: string; key: string } {
  const at = id.indexOf(':')
  return at < 0 ? { kind: '', key: id } : { kind: id.slice(0, at), key: id.slice(at + 1) }
}

// ---------- asking ----------
export interface FindAsk {
  query: string
  /** Only what is tied to every one of these (and the places in a note named itself): a thing's id, a function (`block:http`, `section:http`); or of a kind — `kind:note`. */
  within?: readonly string[]
  /** Hits of each kind. */
  limit?: number
  /** Only the notes and boards of these folders, no other kinds (an agent held to its folders). */
  folders?: readonly string[]
}
export const FIND_LIMIT = { def: 5, max: 20 } as const

export interface ThingHit {
  id: ThingId
  kind: string
  title: string
  at?: number
  /** The start of the text found. */
  snippet?: string
  /** Where in a note it is (kb_read takes it). */
  ref?: string
}
export interface ThingTie {
  hit: ThingHit
  /** How it is tied, in words. */
  why: string
  score: number
}
export interface FindGroup {
  kind: string
  hits: ThingHit[]
  /** How many more there are. */
  more: number
}
/** The places found in a thing's own text: each a hit of it with its line and what is written there. */
export interface FoundInside {
  of: { id: ThingId; title: string }
  hits: ThingHit[]
  more: number
}
/** The app's functions found. */
export interface FoundFeatures {
  hits: FeatureHit[]
  more: number
}
export interface FindResult {
  groups: FindGroup[]
  /** The app's functions (none found — not given); `below` — the things go first: one is named better, or no words were given (all of a scope). */
  features?: FoundFeatures & { below?: true }
  /** What can be done, named by the words; `first` — named better than the functions are. */
  actions?: FoundFeatures & { first?: true }
  /** The places in the text of the things the search is held to, in the order they stand (none — not given). */
  inside?: FoundInside[]
  /** What the best hit is tied to, or the notes having the function named (none — nothing stands out). */
  related?: { of: { id: string; title: string }; ties: ThingTie[] }
  /** The index is still being read after the start: something may be missing. */
  behind?: true
}
/** What of the ids asked about is still there. */
export interface AppKnown {
  things: ThingHit[]
  features: FeatureHit[]
}
