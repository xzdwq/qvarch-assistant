import type { Feature } from '../../../../shared/agent/featureAi'

/**
 * A tab of «Моя работа» as a module: a folder `app/work/tabs/<id>/` (its id — the folder's name), its entry `tab.ts` —
 * plain TypeScript, read by the window, by main (the agent is told of it) and by the tests — and its screen `view.ts`
 * beside it. Relative imports only.
 */
export interface WorkTab extends Feature {
  /** Its place in the tab row (the first one is opened by default). */
  order: number
}
