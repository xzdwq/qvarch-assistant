import type { SafeDoc, SafePinChoice, SafeState } from '../safe/safe'

/** «Сейф»: the documents under a PIN (kept encrypted, apart from the notebook). */
export interface QaSafeApi {
  safeList(): Promise<SafeState>
  /** A new empty document, opened. */
  safeCreate(title: string, pin: SafePinChoice): Promise<SafeDoc>
  /** Opened by its PIN — its text; a wrong one — an error (after several — with a wait). */
  safeOpen(id: string, pin: string): Promise<string>
  safeSave(id: string, text: string): Promise<SafeDoc>
  /** Locked: main forgets its key (no id — every document's). */
  safeLock(id?: string): Promise<void>
  safeRename(id: string, title: string): Promise<SafeDoc>
  /** An opened document's PIN: its own anew, or the safe's. */
  safeSetPin(id: string, pin: SafePinChoice): Promise<void>
  /** The safe's PIN set or changed (`current` — asked for once some document opens by it). */
  safeSetCommonPin(pin: string, current?: string): Promise<void>
  /** To the recycle bin (encrypted as it is). */
  safeDelete(id: string): Promise<void>
  /** A picture kept with an opened document; what its text embeds it by. */
  safeSaveImage(id: string, bytes: Uint8Array): Promise<string>
  /** The same for a picture dragged from a web page (its address). */
  safeFetchImage(id: string, url: string): Promise<string>
  safeReadImage(rel: string): Promise<Uint8Array>
  /** The results of an opened document's blocks (JSON; undefined — none yet). */
  safeLoadRuns(id: string): Promise<string | undefined>
  safeSaveRuns(id: string, json: string): Promise<void>
  /** An opened document is what the window shows: what is copied meanwhile stays out of the clipboard's history. */
  safeInFront(on: boolean): void
  /** The key file saved where the dialog says (its path); undefined — cancelled. */
  safeExportKey(): Promise<string | undefined>
  /** A key file loaded (how many keys it had); undefined — cancelled. */
  safeImportKey(): Promise<number | undefined>
  /** Windows was locked or goes to sleep: every document is to be locked. */
  onSafeLock(cb: () => void): () => void
}
