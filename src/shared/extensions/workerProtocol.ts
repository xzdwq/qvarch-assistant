import type { TrafficFilter, TrafficInfo, TrafficStage } from './traffic'

/**
 * An extension's background (its own process, runner/extWorker.ts) ↔ main: the messages each way. What the process
 * says is the extension's word — main checks it before use.
 */

/** A tab as the background sees it. */
export interface ExtTabInfo {
  id: string
  url: string
  title: string
  /** It plays sound now. */
  audible: boolean
}
/** Where a page's message came from. */
export interface ExtSender {
  tabId: string
  url: string
}

/** Main → the background. */
export type ToWorker =
  /** The first message: its code, its kept data, the app's areas with their methods (`ext.app`). */
  | { type: 'start'; ext: { id: string; name: string; code: string }; storage: Record<string, unknown>; app: Record<string, string[]> }
  /** A request at a stage, for one of its handlers (answered by `callDone` with the call's id). */
  | { type: 'traffic'; callId: number; handler: string; info: TrafficInfo }
  /** A request done, for one of its handlers (nothing is answered). */
  | { type: 'done'; handler: string; info: TrafficInfo }
  /** A page script's question (answered by `callDone` with the call's id). */
  | { type: 'ask'; callId: number; msg: unknown; from: ExtSender }
  /** One of its buttons clicked (a tab's — on that tab). */
  | { type: 'click'; control: string; tabId?: string }
  /** A value one of its buttons turns, changed by the wheel (0–100). */
  | { type: 'change'; control: string; value: number; tabId?: string }
  /** A page script's message. */
  | { type: 'message'; msg: unknown; from: ExtSender }
  /** The answer to its question (`ask`) or its call of the app (`app`). */
  | { type: 'answer'; askId: number; value?: unknown; error?: string }
  /** A value of its kept data set by a page script (undefined — taken away). */
  | { type: 'storage'; key: string; value?: unknown }

/** The background → main. */
export type FromWorker =
  /** Its code ran to the end (what it watches is said). */
  | { type: 'ready' }
  /** Its code failed at once. */
  | { type: 'failed'; error: string }
  /** What of the traffic it takes now (every handler it has). */
  | { type: 'handlers'; list: Array<{ id: string; stage: TrafficStage; filter: TrafficFilter }> }
  /** What main called it for (a request, a page's question) is done. */
  | { type: 'callDone'; callId: number; value?: unknown; error?: string }
  /** A button of its own put / changed (`spec` — ControlSpec), or taken away. */
  | { type: 'ui'; id: string; spec?: unknown }
  /** A line of its console. */
  | { type: 'log'; level: LogLevel; text: string }
  /** A value of its kept data set (undefined — taken away). */
  | { type: 'storage'; key: string; value?: unknown }
  /** A message to a page script of its own (in that tab). */
  | { type: 'toTab'; tabId: string; msg: unknown }
  /** A tab opened. */
  | { type: 'open'; url: string }
  /** A question (answered by `answer`): the tabs open now. */
  | { type: 'ask'; askId: number; op: 'tabs' }
  /** A method of the app (`ext.app.<area>.<method>`), answered by `answer`. */
  | { type: 'app'; askId: number; area: string; method: string; args: unknown[] }

export const LOG_LEVELS = ['log', 'warn', 'error'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]
/** A line of an extension's console as its editor shows it. */
export interface ExtLogLine {
  at: number
  level: LogLevel
  /** Where it came from: its background, or a page (its address). */
  from: string
  text: string
}
