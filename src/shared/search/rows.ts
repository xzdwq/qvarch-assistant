import type { Plan } from '../actions/action'
import type { FeatureHit } from '../things/feature'
import { FIND_LIMIT, thingId, type AppKnown, type FindAsk, type FindGroup, type FindResult, type FoundInside, type ThingHit } from '../things/thing'
import { parseKbRef } from '../notebook/kbChunks'
import { queryStems } from '../things/matchWords'
import { thingKind } from '../things/things'
import { spotValue } from '../values/values'

/** The window's search line as a model: its labels, the rows under it, the one picked. */

/** What the search is held to, shown before the words: a thing, a function, a kind of things (`within` of the question); or a chain of actions being put together. */
export interface SearchLabel {
  id: string
  title: string
  icon: string
  /** The chain so far: what it needs, or what goes next, is asked in the line. */
  plan?: Plan
  /** The words typed stay when it is taken (the rest of what they found); else it begins a new question. */
  keepsWords?: true
}
/** What picking a row does: a function opened, a thing opened, the row made a label, a chain done (`sure` — confirmed), a folder of the rows opened or shut. */
export type SearchPick = { do: 'feature'; id: string } | { do: 'thing'; hit: ThingHit } | { do: 'label' } | { do: 'plan'; plan: Plan; sure?: true } | { do: 'fold' }
/** One of the variants a row has in itself. */
export interface SearchChoice {
  key: string
  title: string
  /** What it is, when its title is only a sign (an emoji). */
  hint?: string
  pick: SearchPick
  label?: SearchLabel
  /** The one set now. */
  on?: boolean
  /** A colour's CSS variable: shown as the colour. */
  cssVar?: string
}
export interface SearchRow {
  key: string
  icon: string
  title: string
  /** Beside the title: the text found, why it is tied. */
  hint: string
  /** At the row's end: where it is. */
  place: string
  pick: SearchPick
  /** The label it makes (→, Tab): what goes on from it; none — nothing does. */
  label?: SearchLabel
  /** Goes on as words in the field instead (an example's answer). */
  fill?: string
  /** Its variants, picked in the row itself; `start` — the one offered first. */
  choices?: readonly SearchChoice[]
  start?: number
  /** What Enter does, when its action is better said in a word. */
  verb?: string
  /** In a tree: how deep it is; a folder. */
  depth?: number
  folder?: boolean
}
export interface SearchGroup {
  key: string
  title: string
  rows: SearchRow[]
}

const KIND = 'kind'
const isKind = (l: SearchLabel): boolean => l.id.startsWith(`${KIND}:`)

/** The question of the line; nothing typed and no labels — none. */
export function askFor(text: string, labels: readonly SearchLabel[]): FindAsk | undefined {
  const query = text.trim()
  if (!query && !labels.length) return undefined
  // (no words, only a sign — an emoji: what has it)
  const sign = query && !labels.length && !queryStems(query).length ? spotValue(query) : undefined
  if (sign) return { query: '', within: [`${sign.type}:${sign.value}`] }
  return { query, ...(labels.length ? { within: labels.map((l) => l.id) } : {}), ...(labels.some(isKind) ? { limit: FIND_LIMIT.max } : {}) }
}

/** An action found, as a row (none — not known here). */
export type ActionRow = (f: FeatureHit) => SearchRow | undefined
/** How a function of a way is shown (an action — by `ActionRow`). */
type Shown = Exclude<FeatureHit['way'], 'run'>
const PICK_OF_WAY: Record<Shown, (f: FeatureHit) => SearchPick> = {
  window: (f) => ({ do: 'feature', id: f.id }),
  notes: () => ({ do: 'label' }),
  things: () => ({ do: 'label' }),
}
const HINT_OF_WAY: Record<Shown, (f: FeatureHit) => string> = {
  window: (f) => f.hint,
  notes: (f) => (f.uses ? `заметок с ним: ${f.uses}` : f.hint),
  things: () => 'показать все',
}
const featureRow = (f: FeatureHit, way: Shown): SearchRow => ({
  key: f.id,
  icon: f.icon,
  title: f.title,
  hint: HINT_OF_WAY[way](f),
  place: f.place,
  pick: PICK_OF_WAY[way](f),
  label: { id: f.id, title: f.title, icon: f.icon },
})
const featureRows = (list: readonly FeatureHit[], action: ActionRow): SearchRow[] => list.flatMap((f) => (f.way === 'run' ? (action(f) ?? []) : featureRow(f, f.way)))
function thingRow(hit: ThingHit, why?: string): SearchRow {
  const { icon } = thingKind(hit.kind)
  return { key: hit.id, icon, title: hit.title, hint: why ?? hit.snippet ?? '', place: '', pick: { do: 'thing', hit }, label: { id: hit.id, title: hit.title, icon } }
}
const andMore = (n: number): string => (n ? ` · ещё ${n}` : '')

/** A kind's things; there are more — a row that holds the search to the kind (held already — only told). */
function kindGroup(g: FindGroup, held: boolean): SearchGroup {
  const { many, icon } = thingKind(g.kind)
  const more: SearchRow = { key: `more:${g.kind}`, icon: 'more', title: `Ещё ${g.more}`, hint: '', place: '', pick: { do: 'label' }, label: { id: thingId(KIND, g.kind), title: many, icon, keepsWords: true } }
  return { key: g.kind, title: `${many}${held ? andMore(g.more) : ''}`, rows: [...g.hits.map((h) => thingRow(h)), ...(g.more && !held ? [more] : [])] }
}

/** The places in the text of a thing held to: each opens there, nothing goes on from it. */
function insideGroup({ of, hits, more }: FoundInside): SearchGroup {
  const row = (hit: ThingHit): SearchRow => {
    const line = parseKbRef(hit.ref ?? '').lineFrom
    return { key: `${hit.id}#L${line}`, icon: thingKind(hit.kind).icon, title: hit.snippet ?? '', hint: '', place: `строка ${line}`, pick: { do: 'thing', hit } }
  }
  return { key: `inside:${of.id}`, title: `В тексте: ${of.title}${andMore(more)}`, rows: hits.map(row) }
}

/** What was found as the line shows it: every thing once, what is a label already left out. */
export function resultGroups(r: FindResult, labels: readonly SearchLabel[], action: ActionRow = () => undefined): SearchGroup[] {
  const held = labels.some(isKind)
  const functions = r.features ? [{ key: 'features', title: `Функции${andMore(r.features.more)}`, rows: featureRows(r.features.hits, action) }] : []
  const actions = r.actions ? [{ key: 'actions', title: `Действия${andMore(r.actions.more)}`, rows: featureRows(r.actions.hits, action) }] : []
  const things = r.groups.map((g) => kindGroup(g, held))
  const related = r.related ? [{ key: 'related', title: `Связано: ${r.related.of.title}`, rows: r.related.ties.map((t) => thingRow(t.hit, t.why)) }] : []
  const found = [...things, ...related]
  const first = r.actions?.first ? actions : []
  const then = r.actions?.first ? [] : actions
  // (no functions — the actions stand under what is named by the words)
  const order = r.features?.below || !r.features ? [...first, ...found, ...functions, ...then] : [...first, ...functions, ...then, ...found]
  return once([...(r.inside ?? []).map(insideGroup), ...order], new Set(labels.map((l) => l.id)))
}
/** Every row once (the first place it has), no empty groups. */
export function once(groups: readonly SearchGroup[], seen: Set<string>): SearchGroup[] {
  return groups.map((g) => ({ ...g, rows: g.rows.filter((r) => !seen.has(r.key) && !!seen.add(r.key)) })).filter((g) => g.rows.length)
}

/** What was opened last, as it is now (what is gone — left out). */
export function recentGroups(ids: readonly string[], known: AppKnown, action: ActionRow = () => undefined): SearchGroup[] {
  const rows = new Map([...known.things.map((h) => thingRow(h)), ...featureRows(known.features, action)].map((r) => [r.key, r]))
  return once([{ key: 'recent', title: 'Недавнее', rows: ids.flatMap((id) => rows.get(id) ?? []) }], new Set())
}

export const rowsOf = (groups: readonly SearchGroup[]): SearchRow[] => groups.flatMap((g) => g.rows)
/** The row `by` steps from the one picked (by its key: rows added do not move it; none, gone — from the first), round the ends. */
export function stepRow(rows: readonly SearchRow[], key: string | undefined, by: number): SearchRow | undefined {
  const at = Math.max(0, rows.findIndex((r) => r.key === key))
  return rows[(at + by + rows.length) % rows.length]
}
