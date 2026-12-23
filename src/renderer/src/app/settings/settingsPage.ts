import type { Feature, FeatureAi } from '../../../../shared/agent/featureAi'

/**
 * A section of the settings (like System Settings: a sidebar, or tabs on top in a narrow window) as a module: a folder
 * `app/settings/pages/<id>/` (its id — the folder's name), its entry `page.ts` — plain TypeScript, read by the window,
 * by main (the agent is told of it) and by the tests — and its panels `view.ts` beside it. Relative imports only.
 */
export interface SettingsPage extends Feature {
  /** Its place in the sidebar. */
  order: number
  icon: string
  /** Its changes apply at once — no «Сохранить» under it. */
  appliesAtOnce?: boolean
}

/** A section the person alone sets (the agent never changes the app's settings). */
export const PERSON_SETS = (why: string): FeatureAi => ({ none: `настраивает только человек: ${why}` })
