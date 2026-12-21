import type { PwBrowser } from '../../notebook/domain/blockInfo'
import type { QaCheck } from '../qa/catalog'

// ---------- a notebook's Playwright block ----------
export interface PwStep {
  name: string
  depth: number
  start: number
  ms?: number
  state: 'run' | 'ok' | 'error'
  error?: string
}
/**
 * The page of the app's own browser a scenario runs in: the block's own tab of the Браузер section, or a browser of
 * a note (`name` — its block's): a page of its own, run apart from the screen, opened where the browser shows now
 * (`wc` — its webview, when it is on the screen) or at its block's address (`url`).
 * `network` — the note's browser's `network:` (its page held back the same way for the run).
 */
export type PwTarget = { kind: 'section' } | { kind: 'note'; note: string; name: string; url?: string; wc?: number; network?: string }
/** A note's browser's run going on, as its component shows it: a picture of the page now; ended — none. */
export interface NoteRunFrame {
  note: string
  name: string
  /** A JPEG data URL. */
  frame?: string
  ended?: boolean
}
export interface PwJob {
  code: string
  ts: boolean
  libs: Array<{ code: string; ts: boolean }>
  ctx: Record<string, unknown>
  /** The note's other blocks as they went (state, time, error, steps) — `runs` in the code. */
  runs?: Record<string, unknown>
  /** The note and the block (where its files go). */
  note: string
  /** The notebook's test files' folder (qa.file('Набор/файл')) — set by the main process. */
  files?: string
  key: string
  name: string
  browser: PwBrowser
  /** The app's own browser (browser=qvarch): which page it runs in. */
  target?: PwTarget
  /** Started not by hand (the AI, the harness, a schedule): the screen is left as it is. */
  quiet?: boolean
  /** What its run before gave (its value — a matrix's outcomes: kept while their inputs are the same). */
  memo?: unknown
  /** Values to run anew though remembered (their labels or values). */
  recheck?: string[]
  headed: boolean
  trace: boolean
  /** With the Браузер section's cookies (its sign-ins). */
  session?: boolean
  timeoutSec?: number
}
export interface PwResult {
  ok: boolean
  value?: unknown
  hasValue?: boolean
  sets?: Record<string, unknown>
  logs: Array<{ level: 'log' | 'info' | 'warn' | 'error'; text: string }>
  steps?: PwStep[]
  /** The ready checks (qa.…): passed / failed / a warning, with their tables. */
  checks?: QaCheck[]
  error?: string
  ms: number
  /** What the run left: final.png / failure.png, trace.zip, allure-results. */
  files?: string[]
  browser?: string
  /** The emit() batches sent (the window waits till it has them all). */
  emits?: number
}
