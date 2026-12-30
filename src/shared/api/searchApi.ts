import type { AppKnown, FindAsk, FindResult } from '../things/thing'

/** The app-wide search of the window's header, and the keys heard on every page of the window. */
export interface QaSearchApi {
  /** Everything the app keeps and does, by words and labels. */
  appFind(ask: FindAsk): Promise<FindResult>
  /** What of these ids (things, functions) is still there. */
  appKnown(ids: string[]): Promise<AppKnown>
  /** The search's key was pressed — in whatever page of the window. */
  onSearchKey(cb: () => void): () => void
  /** The line was closed; `back` — with nothing picked: the page its key was pressed in gets the focus back. */
  searchLeft(back: boolean): void
  /** A field of the settings takes a new combination: the ones set do nothing meanwhile. */
  hotkeyCapture(on: boolean): void
}
