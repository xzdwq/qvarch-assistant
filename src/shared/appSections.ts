import type { ToolArea } from './agent/toolPolicy'
import type { FeatureSet } from './agent/featureAi'

/**
 * The sections of the main window: the ids main and the window speak of (where the person is, where an agent goes).
 * Each section is a module of the window (`renderer/src/app/<id>/section.ts`: its name, place, what the agent does
 * there; `view.ts` beside it — its screen); the tests check that every id has one and every module is one of these.
 */
export const APP_SECTIONS = ['work', 'notebook', 'release', 'browser', 'http', 'terminal', 'tools', 'settings'] as const
export type AppSection = (typeof APP_SECTIONS)[number]
export const isAppSection = (x: unknown): x is AppSection => typeof x === 'string' && (APP_SECTIONS as readonly string[]).includes(x)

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
