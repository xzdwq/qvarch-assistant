import type { Component } from 'vue'
import type { BrowserView } from '../browserViewContext'

/** How a panel's tab is marked: at work (the check on, the inspector on the tab), recording. */
export const PANEL_MARKS = ['live', 'rec'] as const
export type PanelMark = (typeof PANEL_MARKS)[number]
/** How a panel takes the side under the tabs: fills it (its own scrolling inside), grows in it. */
export const PANEL_FILLS = ['side', 'grow'] as const
export type PanelFill = (typeof PANEL_FILLS)[number]

/**
 * A side panel's screen (`panels/<id>/view.ts`, its `view`) — the window's part of the panel's module: the component,
 * what it is given from the browser section, how its tab is marked and counted.
 */
export interface PanelView {
  is: Component
  /** How it takes the side (none — as it is). */
  fill?: PanelFill
  /** Its props and listeners, for the tab shown (none — it needs nothing). */
  bind?: (v: BrowserView) => Record<string, unknown>
  /** Its tab's mark now (none — plain). */
  mark?: (v: BrowserView) => PanelMark | undefined
  /** A number on its tab (0 — none). */
  count?: (v: BrowserView) => number
}
