import type { Feature, FeatureAi } from '../../../../shared/agent/featureAi'

/**
 * A tool of «Инструменты» (the person's workbench) as a module: a folder `app/tools/<id>/` (its id — the folder's
 * name), its entry `tool.ts` — plain TypeScript, read by the window, by main (the agent is told of it) and by the
 * tests — and its screen `view.ts` beside it. Relative imports only.
 */
export interface BenchTool extends Feature {
  /** Its place in «Инструменты» until the person moves it. */
  order: number
  icon: string
  /** What it does, in a line. */
  hint: string
}

/** A converter the agent does as well in its own answer (nothing to open for it). */
export const AGENT_DOES_IT: FeatureAi = { none: 'агент делает это сам в ответе' }
