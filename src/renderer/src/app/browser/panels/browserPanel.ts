import type { Feature } from '../../../../../shared/agent/featureAi'

/**
 * A side panel of the browser as a module: a folder `panels/<id>/` (its id — the folder's name, one of `PANEL_MODES`),
 * its entry `panel.ts` — plain TypeScript, read by the window, by main (the agent is told of it) and by the tests — and
 * its screen `view.ts` beside it (the window's only). Relative imports only.
 */
export type BrowserPanel = Feature & {
  /** Its place among the panels' tabs. */
  order: number
  icon: string
  /** Its tab's hint. */
  title: string
}
