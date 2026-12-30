import type { AppFeature, FeatureGraph, FeatureHit } from '../../shared/things/feature'
import { isWholeMatch, normal } from '../../shared/things/matchWords'
import type { FoundFeatures, ThingId } from '../../shared/things/thing'
import type { GraphView } from './graphView'
import { HELD_MAX, type Scope } from './scope'

/** The app's functions in the app-wide search: the ones a query names, and what of the notebook has them. */

/** The notes having a component or a command — those that may be shown. */
export const notesHaving = (id: string, view: GraphView): ThingId[] => view.holders({ kind: 'feature', name: id }, HELD_MAX).filter((x) => view.files.has(x))

export function featureHit(f: AppFeature, graph: FeatureGraph, view: GraphView): FeatureHit {
  const { id, title, hint, icon, way, how } = f
  return { id, title, hint, icon, way, place: graph.placeOf(f), ...(way === 'notes' ? { uses: notesHaving(id, view).length } : {}), ...(how ? { how } : {}) }
}

export interface FeaturesNamed {
  list: FoundFeatures
  /** The best one is named whole. */
  whole: boolean
  /** How well the best one is named. */
  weight: number
  /** The query is the best one's very name. */
  byName: boolean
  /** The one named whole that notes have. */
  had?: FeatureHit
}

/** What is looked for: what can be done, or the functions themselves. */
export const isAction = (f: AppFeature): boolean => f.way === 'run'
/** The functions found (`of` — which are looked at); with no words — every one of the scope (none named — nothing). One no note has is not offered as «the notes having it». */
export function featuresNamed(query: string, graph: FeatureGraph, view: GraphView, scope: Scope, limit: number, of: (f: AppFeature) => boolean): FeaturesNamed | undefined {
  const among = scope.features
  const found = query.trim() ? graph.find(query, among) : among ? graph.only(among).map((feature) => ({ feature, weight: 0 })) : []
  const all = found
    .filter((x) => of(x.feature))
    .map((x) => ({ hit: featureHit(x.feature, graph, view), weight: x.weight, whole: isWholeMatch(x.weight) }))
    .filter(({ hit }) => hit.uses !== 0)
  if (!all.length) return undefined
  return {
    list: { hits: all.slice(0, limit).map((x) => x.hit), more: Math.max(0, all.length - limit) },
    whole: all[0].whole,
    weight: all[0].weight,
    byName: normal(all[0].hit.title) === normal(query).trim(),
    had: all.find((x) => x.whole && x.hit.uses)?.hit,
  }
}
