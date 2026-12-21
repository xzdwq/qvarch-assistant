/** How the agent panel is shown: over the screen, or docked on the left (the sections narrowed beside it). */
export const AGENT_PANEL_MODES = ['popup', 'docked'] as const
export type AgentPanelMode = (typeof AGENT_PANEL_MODES)[number]
/** What the panel lists: every chat (the feed), or one's own (outside the notes). */
export const AGENT_PANEL_TABS = ['feed', 'own'] as const
export type AgentPanelTab = (typeof AGENT_PANEL_TABS)[number]

/** The panel's width, px. */
export const PANEL_WIDTH = { min: 320, initial: 420, max: 760 } as const
/** What the sections keep at least beside the docked panel, px. */
const SECTIONS_KEEP = 240

/** A width the panel may have in a window this wide. */
export function clampPanelWidth(w: number, room: number): number {
  const most = Math.min(PANEL_WIDTH.max, room - SECTIONS_KEEP)
  return Math.max(PANEL_WIDTH.min, Math.min(w, most))
}

/** The panel's key: Ctrl+J (Cmd+J) — shown or hidden from anywhere, the typing put into it. */
export const isPanelKey = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string }): boolean => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyJ'
