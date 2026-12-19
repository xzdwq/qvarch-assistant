import type { HookHit, HookStatus } from '../hooks'
import type { ExtControl } from './controls'
import type { BrowserExtension, ControlPlace } from './model'
import type { ExtLogLine } from './workerProtocol'

/** How an extension's background is: not running (off / none), starting, running, or failed (why — `error`). */
export const BACKGROUND_STATES = ['off', 'starting', 'running', 'failed'] as const
export type BackgroundStateName = (typeof BACKGROUND_STATES)[number]
export interface BackgroundState {
  state: BackgroundStateName
  error?: string
  /** Its traffic handlers now. */
  handlers: number
  /** Strict and not running: its sites' requests are blocked now. */
  blocking: boolean
}

/** The extensions' news to the window (they go with the browser's: BrowserEvents). */
export interface ExtensionEvents {
  extensions: BrowserExtension[]
  extControls: ExtControl[]
  extStates: Record<string, BackgroundState>
  extLog: { extId: string; line: ExtLogLine }
  extHits: { extId: string; hits: HookHit[] }
  searchStatus: HookStatus
}

/** The Браузер's extensions as the window calls them (window.qa.extensions(method, …)). */
export interface ExtensionsApi {
  list(): BrowserExtension[]
  /** Saved (a new one — no id — gets one). */
  put(x: Partial<BrowserExtension>): BrowserExtension
  remove(id: string): void
  /** A tab's page loaded again (its extensions' CSS / JS again — after an edit). */
  reapply(tabId: string): void
  /** Its background started anew. */
  restart(id: string): void
  states(): Record<string, BackgroundState>
  log(id: string): ExtLogLine[]
  clearLog(id: string): void
  /** Every extension's buttons now. */
  controls(): ExtControl[]
  /** A button clicked (a tab's — on that tab). */
  click(extId: string, controlId: string, tabId?: string): void
  /** A value a button turns, changed by the wheel over it (0–100; a page's button — `tabId` its page's tab). */
  change(extId: string, controlId: string, value: number, tabId?: string): void
  /** Its site kept in the background shown as a tab (closed — back to the background). */
  openPage(extId: string): void
  /** A button put elsewhere by the person (kept with the extension; none — where the extension puts it). */
  place(extId: string, controlId: string, place?: ControlPlace): void
  hits(id: string): HookHit[]
  clearHits(id: string): void
  searchSkip(): void
  searchPause(on: boolean): HookStatus
  searchStatus(): HookStatus
}
export const EXTENSION_METHODS = ['list', 'put', 'remove', 'reapply', 'restart', 'states', 'log', 'clearLog', 'controls', 'click', 'change', 'openPage', 'place', 'hits', 'clearHits', 'searchSkip', 'searchPause', 'searchStatus'] as const satisfies ReadonlyArray<keyof ExtensionsApi>
