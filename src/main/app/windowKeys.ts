import { app as electronApp, webContents, type Input, type WebContents } from 'electron'
import type { KeyPress } from '../../shared/voice/hotkey'
import { releaseHeld } from '../voice/heldKeys'
import { contentsOf, type AppContext } from './appContext'

/** What a key pressed in a page does now; undefined — it is not this rule's. */
export type KeyRule = (page: WebContents, key: Input) => (() => void) | undefined
/** A pressed key as the combinations are compared. */
export const pressOf = (key: Input): KeyPress => ({ code: key.code, ctrl: key.control, alt: key.alt, shift: key.shift, meta: key.meta })

/**
 * The main window's keys heard in every page of it (its own, the browser's, the notes' browser component) before the
 * page sees them. Each feature adds its rule; the first that takes a key has it. The island is left out.
 */
export class WindowKeys {
  /** The settings are taking a new combination: the present ones do nothing meanwhile. */
  capturing = false
  private rules: KeyRule[] = []
  private focused: WebContents | undefined

  constructor(private app: AppContext) {
    electronApp.on('web-contents-created', (_e, wc) => {
      wc.on('focus', () => void (!this.isIsland(wc) && (this.focused = wc)))
      wc.on('before-input-event', (e, key) => {
        if (key.type !== 'keyDown') return
        const act = this.actionOf(wc, key)
        if (!act) return
        e.preventDefault()
        releaseHeld(wc, key)
        if (!key.isAutoRepeat) act()
      })
    })
  }
  add(rule: KeyRule): void {
    this.rules.push(rule)
  }
  /** The page with the focus, or the one that had it last. */
  page(): WebContents | undefined {
    return webContents.getFocusedWebContents() ?? this.focused
  }

  private isIsland(wc: WebContents): boolean {
    return wc === contentsOf(this.app.windows.island?.win)
  }
  private actionOf(wc: WebContents, key: Input): (() => void) | undefined {
    if (this.capturing || this.isIsland(wc)) return undefined
    for (const rule of this.rules) {
      const act = rule(wc, key)
      if (act) return act
    }
    return undefined
  }
}
