import type { Searched } from '../../../shared/agent/featureAi'
import type { SectionAi } from '../../../shared/appSections'

/**
 * A section of the window as a module: a folder `app/<id>/` (its id — the folder's name), its entry `section.ts` —
 * plain TypeScript, read by the window, by main (the agent is told of it) and by the tests — and its screen `view.ts`
 * beside it (the window's only). Relative imports only: main and the tests read it too.
 */

/** Where a section stands: on the bar always; on the bar, movable into «Инструменты»; in «Инструменты» until moved; never (its own button — the settings). */
export const SECTION_PLACES = ['bar', 'movable', 'inTools', 'own'] as const
export type SectionPlace = (typeof SECTION_PLACES)[number]

export interface SectionModule extends Searched {
  /** Its place on the bar (and in lists). */
  order: number
  icon: string
  label: string
  /** What it is, in a line (its item in «Инструменты»). */
  hint: string
  place: SectionPlace
  /** What the agent does there. */
  ai: SectionAi
  /** What an agent may ask opened there when it goes to it (`app_open` target): a field → what it is (none — the section as it is). */
  opens?: Readonly<Record<string, string>>
}
