/**
 * «Сейф»: the documents under a PIN. They live apart from the notebook's files (data/safe, encrypted), so nothing that
 * reads the notebook — search, graph, links, sharing, the AI — knows of them. Here — what both sides share.
 */

/** Whose PIN opens a document: the safe's one, or its own. */
export const SAFE_PINS = ['common', 'own'] as const
export type SafePinKind = (typeof SAFE_PINS)[number]
/** A PIN given to a document: the safe's (typed to prove it is known; the safe has none yet — it is set), or one of its own. */
export interface SafePinChoice {
  kind: SafePinKind
  pin: string
}

/** A document as listed: its name is seen without the PIN, its text is not. */
export interface SafeDoc {
  id: string
  title: string
  ctime: number
  mtime: number
  /** Whose PIN opens it; `other` — of another safe (brought from another computer, or from before the PIN was made anew). */
  pin: SafePinKind | 'other'
  /** This computer has not the key it was encrypted with: it opens after the key file is loaded. */
  noKey?: boolean
}
export interface SafeState {
  docs: SafeDoc[]
  /** The safe has a PIN of its own (documents may take it). */
  hasPin: boolean
}
/** Some document opens by the safe's PIN: to change it the current one is asked for. */
export const isSafePinUsed = (docs: readonly SafeDoc[]): boolean => docs.some((d) => d.pin === 'common')

export const PIN_LENGTH = 4
export const SAFE_TITLE_MAX = 120
export const UNTITLED_SAFE_DOC = 'Без названия'
export const isPin = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(v)
export const cleanSafeTitle = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, SAFE_TITLE_MAX) || UNTITLED_SAFE_DOC

/** Why the PIN typed cannot be taken ('' — it can). `again` — typed the second time (none — a PIN known already: typed once). */
export function pinError(pin: string, again?: string): string {
  if (!isPin(pin)) return `ПИН — ${PIN_LENGTH} цифры`
  return again === undefined || pin === again ? '' : 'ПИН и повтор не совпадают'
}

// ---------- wrong PINs ----------
/** Wrong PINs in a row allowed before each next try has to wait. */
export const FREE_TRIES = 5
const FIRST_WAIT_MS = 30_000
const MAX_WAIT_MS = 15 * 60_000
/** How long the next try waits after so many wrong PINs in a row, ms. */
export const waitAfter = (fails: number): number => (fails < FREE_TRIES ? 0 : Math.min(MAX_WAIT_MS, FIRST_WAIT_MS * 2 ** (fails - FREE_TRIES)))

// ---------- locking by itself ----------
export interface SafePrefs {
  /** An opened document nobody works in is locked after so many minutes. */
  idleMin: number
}
export const DEFAULT_SAFE: SafePrefs = { idleMin: 5 }
export const SAFE_IDLE_RANGE = { min: 1, max: 240 } as const
export function cleanSafePrefs(v: Partial<SafePrefs> | undefined): SafePrefs {
  const n = Math.round(Number(v?.idleMin))
  return { idleMin: Number.isFinite(n) && n > 0 ? Math.min(SAFE_IDLE_RANGE.max, Math.max(SAFE_IDLE_RANGE.min, n)) : DEFAULT_SAFE.idleMin }
}
