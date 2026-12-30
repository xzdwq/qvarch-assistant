import { kbRef } from '../../shared/notebook/kbChunks'
import { kbMatch } from '../../shared/notebook/kbQuery'
import { endpointOf } from '../../notebook/domain/graph/endpoints'
import { FeatureGraph, type FeatureHit } from '../../shared/things/feature'
import { isWholeMatch, matchWeight, otherLayout, queryStems } from '../../shared/things/matchWords'
import { FIND_LIMIT, splitThingId, thingId, type AppKnown, type FindAsk, type FindGroup, type FindResult, type FoundInside, type ThingHit, type ThingId, type ThingTie } from '../../shared/things/thing'
import { isThingKind, THING_KINDS, thingKind } from '../../shared/things/things'
import { walkTies } from '../../shared/things/walk'
import type { GraphStore, KbHit } from '../vault/graphStore'
import { featureHit, featuresNamed, isAction, notesHaving, type FeaturesNamed } from './featureFinds'
import { GraphView } from './graphView'
import { scopeOf, type Scope } from './scope'
import { placesIn } from './textPlaces'

/** What the search stands on. */
export interface AppGraphParts {
  /** The index, the notes just written in it. */
  index(): GraphStore
  /** Every file of the notebook. */
  files(): string[]
  /** The app's other things just changed — into the index. */
  flush(): void
  /** The start's reading of everything still goes on. */
  behind?(): boolean
  /** The app’s functions (none — only things are found). */
  features?: FeatureGraph
}

/** The things looked at by their names (the newest of the matching ones). */
const NAMED_MAX = 500
/** The pieces of notes looked at by their text. */
const PIECES_MAX = 200
/** A note found by its text is below any found by its name. */
const TEXT_WEIGHT = 50
/** What works with the address asked for: right after what is named so. */
const ADDRESS_WEIGHT = 2000
/** The most actions told: «создать» names one of nearly every section. */
const ACTIONS_MIN = 10
/** The notes told of a function found. */
const HAVING_MAX = 12
const SNIPPET_MAX = 160

/** A thing found: how well, where in a note. */
interface Found {
  id: ThingId
  weight: number
  piece?: KbHit
}
const snippetOf = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > SNIPPET_MAX ? `${line.slice(0, SNIPPET_MAX)}…` : line
}

/**
 * The app-wide search: everything the app keeps — notes, boards, tasks, time, requests, chats — and its functions, by words,
 * and what a thing found is tied to, with why. One question for the window's search line and the AI's `app_find`.
 */
export class AppGraph {
  private features: FeatureGraph
  constructor(private parts: AppGraphParts) {
    this.features = parts.features ?? new FeatureGraph()
  }

  private view(folders?: readonly string[]): GraphView {
    this.parts.flush()
    return new GraphView(this.parts.index(), this.parts.files(), folders)
  }

  find(ask: FindAsk): FindResult {
    const view = this.view(ask.folders)
    const scope = scopeOf(ask.within ?? [], view, this.features)
    const first = this.search(ask, view, scope)
    // (nothing — typed in the other keyboard layout, perhaps)
    const other = first.groups.length || first.inside || first.features || first.actions ? undefined : otherLayout(ask.query)
    const found = other ? this.search({ ...ask, query: other }, view, scope) : first
    return this.parts.behind?.() ? { ...found, behind: true } : found
  }
  /** What of these is still there (remembered, a label of the line), as it is now. */
  known(ids: readonly string[]): AppKnown {
    const view = this.view()
    return {
      things: ids.filter((id) => isThingKind(splitThingId(id).kind) && view.thing(id)).map((id) => hitOf({ id, weight: 0 }, view)),
      features: ids.flatMap((id) => this.features.get(id) ?? []).map((f) => featureHit(f, this.features, view)),
    }
  }
  /** What a thing is tied to, the strongest first. */
  related(id: ThingId, folders?: readonly string[]): ThingTie[] {
    return this.tiesOf(id, this.view(folders))
  }

  private tiesOf(id: ThingId, view: GraphView): ThingTie[] {
    return walkTies(id, view).map((t) => ({ hit: hitOf({ id: t.id, weight: 0 }, view), why: t.why, score: t.score }))
  }

  private search(ask: FindAsk, view: GraphView, scope: Scope): FindResult {
    const stems = queryStems(ask.query)
    const found = stems.length ? this.byWords(ask.query, stems, view, scope) : ask.query.trim() ? [] : this.everyOf(view, scope)
    const limit = Math.min(FIND_LIMIT.max, Math.max(1, Math.round(ask.limit ?? FIND_LIMIT.def)))
    const groups = groupsOf(found, view, limit)
    const named = featuresNamed(ask.query, this.features, view, scope, limit, (f) => !isAction(f))
    const doing = featuresNamed(ask.query, this.features, view, scope, Math.max(limit, ACTIONS_MIN), isAction)
    const inside = stems.length ? this.insideOf(ask.query, stems, view, scope, limit) : []
    const best = groups[0]?.hits[0]
    const whole = !!best && isWholeMatch(found.find((f) => f.id === best.id)?.weight ?? 0)
    return {
      groups,
      ...(inside.length ? { inside } : {}),
      ...(named ? { features: { ...named.list, ...((whole && !named.whole) || (best && !ask.query.trim()) ? { below: true as const } : {}) } } : {}),
      ...(doing ? { actions: { ...doing.list, ...(isBetter(doing, named) && !(whole && !doing.byName) ? { first: true as const } : {}) } } : {}),
      ...this.relatedTo(whole ? best : undefined, named?.had, found.length === 1 ? best : undefined, view),
    }
  }
  /** The places in the text of what the search is held to. */
  private insideOf(query: string, stems: readonly string[], view: GraphView, scope: Scope, limit: number): FoundInside[] {
    return scope.own.filter((id) => thingKind(splitThingId(id).kind).lines).flatMap((id) => {
      const places = placesIn(piecesOf(query, view, [view.files.get(id)!]), stems)
      const hit = hitOf({ id, weight: 0 }, view)
      return places.length ? [{ of: { id, title: hit.title }, hits: places.slice(0, limit).map((p) => ({ ...hit, ...p })), more: Math.max(0, places.length - limit) }] : []
    })
  }
  /** What stands out — a thing named whole, a function notes have, the only thing found — and what it is tied to. */
  private relatedTo(named: ThingHit | undefined, had: FeatureHit | undefined, only: ThingHit | undefined, view: GraphView): Pick<FindResult, 'related'> {
    if (!named && had) {
      const ties = notesHaving(had.id, view).slice(0, HAVING_MAX).map((id) => ({ hit: hitOf({ id, weight: 0 }, view), why: `есть «${had.title}»`, score: 1 }))
      return { related: { of: { id: had.id, title: had.title }, ties } }
    }
    const of = named ?? only
    return of ? { related: { of: { id: of.id, title: of.title }, ties: this.tiesOf(of.id, view) } } : {}
  }

  /** No words: every thing of the scope (none named — nothing). */
  private everyOf(view: GraphView, scope: Scope): Found[] {
    if (scope.open) return []
    const whole = scope.kinds?.length ? [...view.files.keys(), ...view.matching([], scope.kinds, NAMED_MAX)] : []
    return [...new Set([...scope.ids, ...whole])].filter((id) => shown(id, view, scope)).map((id) => ({ id, weight: scope.weight(id) }))
  }

  private byWords(query: string, stems: readonly string[], view: GraphView, scope: Scope): Found[] {
    const found = new Map<ThingId, Found>()
    const { kinds } = scope
    const named = kinds?.length === 0
      ? scope.ids
      : [
          ...scope.ids,
          // the query itself a thing's id or key: found however many others match
          query.trim(),
          ...THING_KINDS.flatMap((k) => [thingId(k.id, query.trim()), thingId(k.id, query.trim().toUpperCase())]),
          ...view.files.keys(),
          ...view.matching(stems, kinds, NAMED_MAX, query.trim()),
        ]
    for (const id of new Set(named)) {
      const t = shown(id, view, scope) ? view.thing(id) : undefined
      const weight = t && (id === query.trim() ? Infinity : matchWeight(t.title, t.words, stems, query))
      if (weight) found.set(id, { id, weight })
    }
    for (const [id, weight] of byAddress(query, view)) if (shown(id, view, scope) && (found.get(id)?.weight ?? 0) < weight) found.set(id, { id, weight })
    // (the notes that may be shown are named to the index: the others take no place among the pieces looked at)
    const held = view.closed || scope.ids.length ? [...view.files].flatMap(([id, path]) => (shown(id, view, scope) ? [path] : [])) : undefined
    piecesOf(query, view, held).forEach((piece, i) => {
      const id = [...FILES].map((kind) => thingId(kind, piece.path)).find((x) => view.files.has(x))
      if (!id || !shown(id, view, scope)) return
      const was = found.get(id)
      if (!was) found.set(id, { id, weight: TEXT_WEIGHT - (i * TEXT_WEIGHT) / (PIECES_MAX + 1), piece })
      else was.piece ??= piece
    })
    return [...found.values()]
  }
}

/** The pieces of notes (`held` — of these only) with every word of the query; none — with some of them (a key, a number, an address is never found by a part). */
function piecesOf(query: string, view: GraphView, held?: readonly string[]): KbHit[] {
  const search = (match: string | undefined) => (match ? view.store.kbSearch(match, PIECES_MAX, held) : [])
  const whole = search(kbMatch(query, 'every'))
  return whole.length || /\d/.test(query) || endpointOf(query) ? whole : search(kbMatch(query))
}

/** An action is what was asked for sooner than a function: named so exactly, or named better (a thing named whole — sooner than one not named exactly). */
const isBetter = (action: FeaturesNamed, named: FeaturesNamed | undefined): boolean => !named || (action.byName && !named.byName) || action.weight > named.weight

/** What works with an address asked for (a request, a note's block), whatever its parameters; a site alone — what is of it. */
function byAddress(query: string, view: GraphView): Map<ThingId, number> {
  const e = endpointOf(query)
  const node = e?.path ? { kind: 'endpoint' as const, name: e.path } : e?.host ? { kind: 'host' as const, name: e.host } : undefined
  return new Map(node ? view.holders(node, NAMED_MAX).map((id) => [id, ADDRESS_WEIGHT]) : [])
}

/** The kinds whose text is in the index. */
const FILES = THING_KINDS.filter((k) => k.file).map((k) => k.id)

/** There is such a thing, it may be shown, the scope has it. */
function shown(id: ThingId, view: GraphView, scope: Scope): boolean {
  const { kind } = splitThingId(id)
  return isThingKind(kind) && scope.has(id) && !!view.thing(id)
}

function hitOf(f: Found, view: GraphView): ThingHit {
  const t = view.thing(f.id)
  return {
    id: f.id,
    kind: splitThingId(f.id).kind,
    title: t?.title ?? '',
    ...(t?.at ? { at: t.at } : {}),
    ...(f.piece ? { snippet: snippetOf(f.piece.text), ref: kbRef(f.piece.path, f.piece.lineFrom, f.piece.lineTo) } : {}),
  }
}

/** The things found by their kinds: the best kind first, the best of each first. */
function groupsOf(found: readonly Found[], view: GraphView, limit: number): FindGroup[] {
  const by = new Map<string, Found[]>()
  for (const f of found) {
    const { kind } = splitThingId(f.id)
    by.set(kind, [...(by.get(kind) ?? []), f])
  }
  const at = (f: Found) => view.thing(f.id)?.at ?? 0
  return [...by]
    .map(([kind, list]) => ({ kind, list: list.sort((a, b) => b.weight - a.weight || at(b) - at(a) || a.id.localeCompare(b.id)) }))
    .sort((a, b) => b.list[0].weight - a.list[0].weight || thingKind(a.kind).order - thingKind(b.kind).order)
    .map(({ kind, list }) => ({ kind, hits: list.slice(0, limit).map((f) => hitOf(f, view)), more: Math.max(0, list.length - limit) }))
}
