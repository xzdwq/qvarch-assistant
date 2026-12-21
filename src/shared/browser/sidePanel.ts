/** What the browser's side panel shows: «Проверка», the recording, «Карта API», the extensions, the inspector, the history, the passwords. */
export const PANEL_MODES = ['rec', 'extensions', 'check', 'map', 'inspect', 'history', 'passwords'] as const
export type PanelMode = (typeof PANEL_MODES)[number]
export const isPanelMode = (v: unknown): v is PanelMode => typeof v === 'string' && (PANEL_MODES as readonly string[]).includes(v)
