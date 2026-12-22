/**
 * The browser's side panels by id — each one a module `app/browser/panels/<id>/` (what it is, what the agent does there,
 * its screen); the ids are the contract the code names a panel by (the tests check every id has its module).
 */
export const PANEL_MODES = ['rec', 'extensions', 'check', 'map', 'inspect', 'history', 'passwords'] as const
export type PanelMode = (typeof PANEL_MODES)[number]
export const isPanelMode = (v: unknown): v is PanelMode => typeof v === 'string' && (PANEL_MODES as readonly string[]).includes(v)
