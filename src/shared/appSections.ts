import type { ToolArea } from './agent/toolPolicy'
import type { FeatureSet } from './agent/featureAi'

/**
 * A section of the main window by its id: its module's folder name (`renderer/src/app/<id>/section.ts`: its name,
 * place, what the agent does there; `view.ts` beside it — its screen). What sections there are — only the modules
 * found (`app/sectionModules.ts`: `SECTIONS`, `isAppSection`).
 */
export type AppSection = string

/**
 * What the agent does in a section: the area of its tools and the features there (each saying its tools or why it is
 * the person's only), or — none — why the agent does nothing there.
 */
export type SectionAi = { area: ToolArea; features?: FeatureSet } | { features: FeatureSet } | { none: string }

/** A section as the agent's context is told of it (from its module). */
export interface SectionSaid {
  id: AppSection
  label: string
  ai: SectionAi
}
