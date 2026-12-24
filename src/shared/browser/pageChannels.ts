import type { InspectCommand } from './inspect/pageCommands'
import type { PageLook } from './pageLook'
import type { PageAgentCmd } from './pageAgent'

/**
 * The contract between the browser's pages (their preload, isolated from the site) and the main process: one
 * channel per message, named here once — the preload and main both take the names and payloads from this table.
 * What a page says is the page's word: main checks it before use.
 */

/** A login as a sign-in form holds it. */
export type PageLogin = { username: string; password: string }
/** The rulers over a page: on, and the guides pulled out of them (px from the left / the top). */
export type PageRuler = { on: boolean; v: number[]; h: number[] }
/** A recorded scenario's line from the page; `replace` — the same click just written (a double click stands for it). */
export type PageRecAct = {
  code: string
  note?: string
  replace?: string
  /** Files picked into a file field / dropped onto an element: kept with the notebook, the line made from them there. */
  files?: { how: 'input' | 'drop'; loc: string; paths: string[]; where: string; opener?: boolean }
}
/** A page recorded in: recording or not, how many lines so far. */
export type PageRecState = { on: boolean; count: number }

/** What an extension's background answers its page script: its value, or why there is none. */
export type ExtAnswer = { value?: unknown; error?: string }

/** Main → page (no answer). */
export interface PageEvents {
  /** Record (or stop recording) this page's clicks and typing. */
  rec: [on: boolean]
  /** «Стоп»: write down what is not written yet, then say so (`recFlushed` with this id). */
  recFlush: [ackId: string]
  /** A saved login typed into the page's sign-in form. */
  pwFill: [login: PageLogin]
  ruler: [ruler: PageRuler]
  /** What may be acted on in this page (answered by `lookReply` with this id). */
  look: [id: string]
  /** An AI agent's command (answered by `agentReply` with this id). */
  agentCmd: [id: string, cmd: PageAgentCmd]
  /** The inspector's frame and card over the element under the pointer: on / off. */
  inspect: [on: boolean]
  /** A command to the page's inspector (answered by `inspectReply` with this id). */
  inspectCmd: [id: string, cmd: InspectCommand]
  /** An extension's message to its page script (from its background). */
  extMessage: [extId: string, msg: unknown]
  /** A button the page script put was clicked. */
  extClick: [extId: string, controlId: string]
  /** A value the page script's button turns was changed (the wheel over it). */
  extChange: [extId: string, controlId: string, value: number]
}
/** Page → main (no answer). */
export interface PageSends {
  recAct: [act: PageRecAct]
  recFlushed: [ackId: string]
  /** A sign-in form was sent: offer to keep the login. */
  pwSubmit: [login: PageLogin]
  rulerSet: [ruler: PageRuler]
  lookReply: [id: string, look: PageLook]
  agentReply: [id: string, answer: unknown]
  inspectReply: [id: string, answer: unknown]
  /** An extension's page script (its link's token) → its background. */
  extSend: [extId: string, token: string, msg: unknown]
  /** A line of an extension's page script's console. */
  extPageLog: [extId: string, token: string, level: string, text: string]
  /** An extension's page script puts a button of this tab (`spec` none — takes it away). */
  extUi: [extId: string, token: string, id: string, spec?: unknown]
  /** An extension's page script sets a value of its kept data (undefined — takes it away). */
  extStorageSet: [extId: string, token: string, key: string, value?: unknown]
}
/** Page → main, answered. */
export interface PageAsks {
  recGet: PageRecState | null
  /** The site's saved login (the page's own origin only). */
  pwGet: PageLogin | null
  rulerGet: PageRuler | null
  /** A new page of the tab: is its inspector on. */
  inspectGet: boolean
  /** An extension's page script links up: is its token this page's (only then it hears its extension). */
  extConnect: boolean
  /** An extension's kept data (a page script with its token; not its page — none). */
  extStorage: Record<string, unknown> | null
  /** An extension's page script asks its background. */
  extAsk: ExtAnswer
}
/** The questions that carry arguments (the others ask with none: who asks is the key). */
export interface PageAskArgs {
  extConnect: [extId: string, token: string]
  extStorage: [extId: string, token: string]
  extAsk: [extId: string, token: string, msg: unknown]
}
export type PageAskArgsOf<K extends keyof PageAsks> = K extends keyof PageAskArgs ? PageAskArgs[K] : []
export type PageChannel = keyof PageEvents | keyof PageSends | keyof PageAsks

export const PAGE_CHANNELS = {
  rec: 'qa:pwrec',
  recFlush: 'qa:pwrec-flush',
  recFlushed: 'qa:pwrec-flushed',
  recAct: 'qa:pwrec-act',
  recGet: 'qa:pwrec-get',
  pwFill: 'qa:bpw-fill',
  pwSubmit: 'qa:bpw-submit',
  pwGet: 'qa:bpw-get',
  ruler: 'qa:ruler',
  rulerSet: 'qa:ruler-set',
  rulerGet: 'qa:ruler-get',
  look: 'qa:page-look',
  lookReply: 'qa:page-look-reply',
  agentCmd: 'qa:page-agent',
  agentReply: 'qa:page-agent-reply',
  inspect: 'qa:inspect',
  inspectCmd: 'qa:inspect-cmd',
  inspectReply: 'qa:inspect-reply',
  inspectGet: 'qa:inspect-get',
  extMessage: 'qa:ext-message',
  extClick: 'qa:ext-click',
  extChange: 'qa:ext-change',
  extSend: 'qa:ext-send',
  extPageLog: 'qa:ext-page-log',
  extUi: 'qa:ext-ui',
  extStorageSet: 'qa:ext-storage-set',
  extConnect: 'qa:ext-connect',
  extStorage: 'qa:ext-storage',
  extAsk: 'qa:ext-ask',
} as const satisfies Record<PageChannel, string>
