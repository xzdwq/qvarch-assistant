import type { Feature } from '../../../../shared/agent/featureAi'

/**
 * A tab of the terminal's side panel as a module: a folder `app/terminal/sideTabs/<id>/` (its id — the folder's name;
 * the tabs there are — the folders found), its entry `tab.ts` — plain TypeScript, read by the window, by main (the agent
 * is told of it) and by the tests — and its list `view.ts` beside it. Relative imports only.
 */
export interface TermSideTab extends Feature {
  /** Its place in the tab row. */
  order: number
  icon: string
  /** Shown when none was chosen yet (one tab says so; none — the first in the row). */
  opensFirst?: true
}
