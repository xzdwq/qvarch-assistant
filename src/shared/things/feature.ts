import { calledText, calledWeight, isNamed, normal, queryStems, type CalledText } from './matchWords'

/**
 * The app's functions — its sections, panels, tools, settings, a note's blocks… — as the app-wide search has them. Each
 * is a module that says its words; how the modules of a kind are taken — `renderer/src/app/search/features/<kind>/`.
 */

/**
 * What picking one does: opens it in the window; shows the notes having it (a block — with none it is not offered);
 * shows the things of a kind; does it (an action).
 */
export const FEATURE_WAYS = ['window', 'notes', 'things', 'run'] as const
export type FeatureWay = (typeof FEATURE_WAYS)[number]

export interface AppFeature {
  /** `<kind>:<its module's folder>` — `panel:check`. */
  id: string
  kind: string
  title: string
  /** What it is, in a line ('' — its name says it). */
  hint: string
  icon: string
  words: readonly string[]
  /** The features it goes with (said on one side, seen from both). */
  relates: readonly string[]
  /** The feature it is a part of (a panel — the browser). */
  home?: string
  /** An action's values, for the AI. */
  how?: string
  way: FeatureWay
}
export interface FoundFeature {
  feature: AppFeature
  weight: number
}

/** The functions and how they go together. In memory: the modules are the source, nothing to go stale. */
export class FeatureGraph {
  private byId: ReadonlyMap<string, AppFeature>
  private links = new Map<string, Set<string>>()
  private texts: ReadonlyMap<string, CalledText>

  constructor(private all: readonly AppFeature[] = []) {
    this.byId = new Map(all.map((f) => [f.id, f]))
    this.texts = new Map(all.map((f) => [f.id, calledText(f.title, f.words, this.placeOf(f))]))
    for (const f of all)
      for (const id of [...f.relates, ...(f.home ? [f.home] : [])]) {
        this.link(f.id, id)
        this.link(id, f.id)
      }
  }
  private link(from: string, to: string): void {
    const s = this.links.get(from) ?? new Set()
    this.links.set(from, s.add(to))
  }

  get(id: string): AppFeature | undefined {
    return this.byId.get(id)
  }
  /** What a function goes with, what it is a part of, its parts. */
  near(id: string): ReadonlySet<string> {
    return this.links.get(id) ?? new Set()
  }
  /** All a function is made of: its parts, their parts (a section — its tabs, what they do), not itself. */
  partsOf(id: string): ReadonlySet<string> {
    const parts = new Set<string>()
    const add = (of: string): void => {
      for (const x of this.near(of))
        if (x !== id && !parts.has(x) && this.byId.get(x)?.home === of) {
          parts.add(x)
          add(x)
        }
    }
    add(id)
    return parts
  }
  /** Where one is, in a word: what it is a part of. */
  placeOf(f: AppFeature): string {
    return (f.home && this.byId.get(f.home)?.title) || ''
  }
  /** The ones of these (all — none given), as they stand. */
  only(ids?: ReadonlySet<string>): readonly AppFeature[] {
    return ids ? this.all.filter((f) => ids.has(f.id)) : this.all
  }

  /** The functions a query names, the best first; one a query only has letters of is not named. */
  find(query: string, among?: ReadonlySet<string>): FoundFeature[] {
    if (!query.trim()) return []
    const stems = queryStems(query)
    const want = normal(query).trim()
    return this.only(among)
      .map((feature, i) => ({ feature, weight: calledWeight(this.texts.get(feature.id)!, stems, want), i }))
      .filter((x) => isNamed(x.weight))
      .sort((a, b) => b.weight - a.weight || a.i - b.i)
      .map(({ feature, weight }) => ({ feature, weight }))
  }
}

/** A function found, as it is shown and told. */
export interface FeatureHit {
  id: string
  title: string
  hint: string
  icon: string
  place: string
  way: FeatureWay
  /** How many notes have it (a block, a command). */
  uses?: number
  /** An action's values, for the AI. */
  how?: string
}
