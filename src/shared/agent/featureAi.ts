/**
 * What an agent knows of a feature of the window (a panel, a tool of «Инструменты»): the agent's tools it is done
 * with, or — none — why it is the person's only. Required in each feature registry: a new feature says it, or the
 * build fails; the tools named are checked to exist (tests/agent/featureAi.test.ts).
 */
export type FeatureAi = { tools: readonly string[] } | { none: string }

/** A feature as the registries hold it: its name as the person sees it and what the agent knows of it. */
export interface Feature {
  label: string
  ai: FeatureAi
  /** Its own features (a panel's menu, a submenu's items) — each saying it too; not told the agent, only checked. */
  parts?: FeatureSet
}
/** A registry of features (by id). */
export type FeatureSet = Readonly<Record<string, Feature>>

/** The features in a line: each one done with tools — by its tools, the rest — the person's only. */
export function featuresLine(set: FeatureSet): string {
  const all = Object.values(set)
  const done = all.flatMap((f) => ('tools' in f.ai ? [`${f.label} — ${f.ai.tools.join(', ')}`] : []))
  const own = all.filter((f) => 'none' in f.ai).map((f) => f.label)
  return [...done, own.length ? `только у человека: ${own.join(', ')}` : ''].filter(Boolean).join('; ')
}

/** Every feature of a set, its parts' too (to check them all). */
export const allFeatures = (set: FeatureSet): Feature[] => Object.values(set).flatMap((f) => [f, ...(f.parts ? allFeatures(f.parts) : [])])

/** The tools a set names, its parts' too (to check that they exist). */
export const featureTools = (set: FeatureSet): string[] => allFeatures(set).flatMap((f) => ('tools' in f.ai ? [...f.ai.tools] : []))
