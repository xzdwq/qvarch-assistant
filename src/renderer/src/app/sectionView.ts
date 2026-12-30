import type { Component } from 'vue'
import type { PublicSettings } from '@shared/types'
import type { NavTarget } from '../lib/agent/navigate'

/** What the window gives a section's screen: the settings, and a way to say they changed. */
export interface ShellCtx {
  settings: PublicSettings
  setSettings: (s: PublicSettings) => void
}

/**
 * A section's screen (`app/<id>/view.ts`, its `view`) — the window's part of the section's module: the component, what
 * it is given, how its screen fits the area, what is open there for the agent, how an agent goes there.
 */
export interface SectionView {
  view: Component
  /** Its props and listeners from the window (none — it needs nothing). */
  bind?: (ctx: ShellCtx) => Record<string, unknown>
  /** Its screen grows with its content: the area scrolls it (else it fills the area and scrolls inside). */
  page?: true
  /** Asked for while the person has it off the menu: shown this way instead (none — the section itself opens). */
  offMenu?: () => void
  /** What is open there now, in words for the agent (none — nothing to say). */
  open?: () => string | undefined
  /** Gone to by an agent, with what is asked opened there (none — the section shown as it is). */
  go?: (t: NavTarget) => Promise<void> | void
}
