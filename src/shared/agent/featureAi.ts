/**
 * What an agent knows of a feature of the window (a panel, a tool of «Инструменты»): the agent's tools it is done
 * with, or — none — why it is the person's only. Required in each feature registry: a new feature says it, or the
 * build fails; the tools named are checked to exist (tests/agent/featureAi.test.ts).
 */
export type FeatureAi = { tools: readonly string[] } | { none: string }

/** What is done in the window, its name as the person sees it and what the agent knows of it. */
export interface FeaturePart {
  label: string
  ai: FeatureAi
  /** Its own features (a panel's menu, a submenu's items) — each saying it too; not told the agent, only checked. */
  parts?: FeatureSet
}
/** How a feature is found by the app-wide search: said in its module. */
export interface Searched {
  /** The words it is looked for by, Russian and English, synonyms (its name is one by itself). */
  words: readonly string[]
  /** The features it goes with, by their ids (`block:http`): said on one side, seen from both. */
  relates?: readonly string[]
}
/** A feature with a module of its own (a panel, a tool, a tab…): found by the search. */
export interface Feature extends FeaturePart, Searched {}
/** A registry of features (by id). */
export type FeatureSet = Readonly<Record<string, FeaturePart>>

/** The features in a line: each one done with tools — by its tools, the rest — the person's only. */
export function featuresLine(set: FeatureSet): string {
  const all = Object.values(set)
  const done = all.flatMap((f) => ('tools' in f.ai ? [`${f.label} — ${f.ai.tools.join(', ')}`] : []))
  const own = all.filter((f) => 'none' in f.ai).map((f) => f.label)
  return [...done, own.length ? `только у человека: ${own.join(', ')}` : ''].filter(Boolean).join('; ')
}

/** Every feature of a set, its parts' too (to check them all). */
export const allFeatures = (set: FeatureSet): FeaturePart[] => Object.values(set).flatMap((f) => [f, ...(f.parts ? allFeatures(f.parts) : [])])

/** The tools a set names, its parts' too (to check that they exist). */
export const featureTools = (set: FeatureSet): string[] => allFeatures(set).flatMap((f) => ('tools' in f.ai ? [...f.ai.tools] : []))
