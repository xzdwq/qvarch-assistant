/** How the agent panel is shown: over the screen, or docked on its side (the sections narrowed beside it). */
export const AGENT_PANEL_MODES = ['popup', 'docked'] as const
export type AgentPanelMode = (typeof AGENT_PANEL_MODES)[number]
export const AGENT_PANEL_MODE_LOOK: Record<AgentPanelMode, { icon: string; label: string }> = {
  popup: { icon: 'layers', label: 'Поверх экрана' },
  docked: { icon: 'pin', label: 'Закреплена рядом' },
}

/** The window's side the panel is on (docked beside the sections or shown over them). */
export const AGENT_PANEL_SIDES = ['left', 'right'] as const
export type AgentPanelSide = (typeof AGENT_PANEL_SIDES)[number]
export const AGENT_PANEL_SIDE_LOOK: Record<AgentPanelSide, { icon: string; label: string }> = {
  left: { icon: 'arrowLeft', label: 'Слева' },
  right: { icon: 'arrowRight', label: 'Справа' },
}

/** The width its inner edge dragged to `x` gives (the edge facing the sections: the right one on the left side). */
export const gripWidth = (side: AgentPanelSide, box: { left: number; right: number }, x: number): number => (side === 'left' ? x - box.left : box.right - x)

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
