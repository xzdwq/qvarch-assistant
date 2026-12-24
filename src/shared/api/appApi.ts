import type { PublicSettings, Selection, SettingsPatch } from '../types'
import type { Dock } from '../island'
import type { IslandChatOp, IslandChatState } from '../islandChat'
import type { IslandNotice } from '../islandNotice'
import type { ThemeRoot } from '../theme'
import type { AppInfo } from '../appInfo'

export interface IslandLayout {
  /** Island sits in the lower half of the screen → content grows upward. */
  up: boolean
  /** Stuck to a screen edge (a slim pill without the rounding on that side; upright at a side edge). */
  dock?: Dock
  /** At a side edge: where the pill's centre is, from the window's top (px). */
  offset?: number
}

export type AppCommand = 'island-toggle' | 'island-reset' | 'quit' | 'devtools' | 'open-data-folder' | 'reload'

/** The app shell: settings, windows and navigation, the island, the system clipboard. */
export interface QaAppApi {
  /** Cut marker shared by all windows. */
  getSelection(): Promise<Selection | null>
  setSelection(sel: Selection | null): void

  /** The theme for the window's root, at once: the preload puts it there before the first paint (no flash of another theme). */
  themeNow(): ThemeRoot
  /** «Свойства»: the versions it is built of, the system, its files. */
  appInfo(): Promise<AppInfo>
  getSettings(): Promise<PublicSettings>
  updateSettings(patch: SettingsPatch): Promise<PublicSettings>
  /** Settings changed (in any window). */
  onSettings(cb: (s: PublicSettings) => void): () => void

  /**
   * Island: the pointer is over the visible content (decided by the renderer in its own coordinates —
   * robust across monitors with different scaling). Everything else stays click-through.
   */
  islandSolid(solid: boolean): void
  /** Where the island's content is in its window (px) — main docks it by that rectangle. */
  islandRect(r: { x: number; y: number; width: number; height: number }): void
  /** Island: give keyboard focus back to the previous app. */
  islandBlur(): void
  islandFocus(): void
  getIslandLayout(): Promise<IslandLayout>

  openMain(day?: string, entryId?: string): void
  command(cmd: AppCommand): void

  /**
   * A place to show; `run` — a scenario run in the Браузер's tab: `start` — shown for it, `end` — back to where the
   * window was (if the person stayed there meanwhile).
   */
  onNavigate(cb: (nav: { day?: string; entryId?: string; view?: 'day' | 'log' | 'settings' | 'browser'; run?: 'start' | 'end' }) => void): () => void
  /** Global hotkey: expand the island and focus the label input. */
  onIslandHotkey(cb: () => void): () => void
  /** From main: a native drag has ended (`moved`), or the cursor went far away (`leave`, a safety net). */
  onIslandHover(cb: (h: { moved?: boolean; leave?: boolean }) => void): () => void
  onIslandLayout(cb: (layout: IslandLayout) => void): () => void

  /** The main window tells the chats' short state (for the island). */
  islandChatPublish(state: IslandChatState): void
  /** The island: the chats' short state now, and as it changes. */
  islandChatGet(): Promise<IslandChatState>
  onIslandChat(cb: (state: IslandChatState) => void): () => void
  /** The island asks the main window to do something with the chats (islandChat.ts IslandChatOps): its answer. */
  islandChatCall(op: IslandChatOp, args: Record<string, unknown>): Promise<unknown>
  /** The main window: the island's ask (answered by islandChatReply). */
  onIslandChatCall(cb: (id: string, op: IslandChatOp, args: Record<string, unknown>) => void): () => void
  islandChatReply(id: string, ok: boolean, value: unknown): void
  /** The island: a reminder fired. */
  onIslandNotice(cb: (n: IslandNotice) => void): () => void

  /** A dropped file's path on disk. */
  pathForFile(file: File): string
  openExternal(url: string): void
  /** A picture (PNG / JPEG bytes) into the system clipboard. */
  copyImage(bytes: Uint8Array): Promise<void>
  /** A text into the system clipboard by main (works with the focus in a page of the browser too). */
  copyText(text: string): Promise<void>
}
