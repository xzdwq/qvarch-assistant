import type { AppFeature, FeatureWay } from '../../../../../shared/things/feature'

/**
 * A kind of the app's functions as the search has it: a folder `app/search/features/<kind>/` (its id — the folder's
 * name), its `kind.ts` — plain TypeScript, read by the window, by main (the agent finds functions too) and by the tests —
 * takes the functions from their own collector; `view.ts` beside it — how one opens (only of a kind opened in the window).
 */
export interface FeatureKind {
  /** Its place among functions named equally well. */
  order: number
  /** What picking one does. */
  way: FeatureWay
  features: () => readonly FeatureSaid[]
}
/** A function as its module says it (`relates` — none said: goes with nothing). */
export type FeatureSaid = Pick<AppFeature, 'id' | 'title' | 'icon' | 'words'> & Partial<Pick<AppFeature, 'hint' | 'relates' | 'home' | 'how'>>
