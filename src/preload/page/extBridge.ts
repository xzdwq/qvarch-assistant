/// <reference lib="dom" />
import { contextBridge } from 'electron'
import type { LogLevel } from '../../shared/extensions/workerProtocol'
import { askMain, onMain, sendMain } from '../pageIpc'

/**
 * The link of the extensions' page scripts to their extensions: `window.__qaExt.connect(id, token)` (put before the
 * site's own scripts run; it cannot be replaced) gives a script its `qa`. Main issues each script a token with its
 * code and takes nothing without it; a link hears its extension only once main has taken its token — the site,
 * which does not know the token, can neither speak for an extension nor hear it.
 */

/** One extension's link on this page. */
interface Link {
  ok: Promise<boolean>
  listeners: Array<(msg: unknown) => void>
  clicks: Map<string, () => void>
  changes: Map<string, (value: number) => void>
  /** A line for its extension's log. */
  log: (level: LogLevel, text: string) => void
}
const links = new Map<string, Link>()

/** A call of the page's script: its error into the page's console and its extension's log, never into the link. */
function safely(link: Link, fn: () => unknown, what: string): void {
  const fail = (e: unknown) => {
    console.error(`[расширение] ${what}:`, e)
    link.log('error', `${what}: ${e instanceof Error ? e.message : String(e)}`)
  }
  try {
    const r = fn()
    if (r instanceof Promise) r.catch(fail)
  } catch (e) {
    fail(e)
  }
}

/** An extension's `qa` for its page script. */
function connect(rawId: unknown, rawToken: unknown) {
  const id = String(rawId)
  const token = String(rawToken)
  const ok = askMain('extConnect', id, token).catch(() => false)
  const when = (fn: () => void) => void ok.then((yes) => yes && fn())
  const log = (level: LogLevel, text: string) => when(() => sendMain('extPageLog', id, token, String(level), String(text)))
  const link: Link = { ok, listeners: [], clicks: new Map(), changes: new Map(), log }
  when(() => links.set(id, link))
  const data = async () => ((await link.ok) ? ((await askMain('extStorage', id, token).catch(() => null)) ?? {}) : {})
  return {
    /** A line of the script's console (its `console`, not its `qa`: pageLink.ts). */
    log,
    /** A message to its background: `ext.onMessage(fn)` there. */
    send: (msg: unknown) => when(() => sendMain('extSend', id, token, msg)),
    /** A question to its background: what `ext.onAsk(fn)` there returns. */
    ask: async (msg: unknown) => {
      if (!(await link.ok)) throw new Error('Расширение выключено')
      const a = await askMain('extAsk', id, token, msg)
      if (a.error !== undefined) throw new Error(a.error)
      return a.value
    },
    /** Its background's message to this page: `ext.tabs.send(tabId, msg)` there. */
    onMessage: (fn: (msg: unknown) => void) => void (typeof fn === 'function' && link.listeners.push(fn)),
    ui: {
      /** A button of this tab: `{ text, icon, title, place: 'bar' | 'tab', active, order }`. */
      set: (control: unknown, spec: unknown) => when(() => sendMain('extUi', id, token, String(control), spec)),
      remove: (control: unknown) => when(() => sendMain('extUi', id, token, String(control))),
      onClick: (control: unknown, fn: () => void) => void (typeof fn === 'function' && link.clicks.set(String(control), fn)),
      /** A button with `value`: the wheel over it changed the value (0–100). */
      onChange: (control: unknown, fn: (value: number) => void) => void (typeof fn === 'function' && link.changes.set(String(control), fn)),
    },
    storage: {
      get: async (key: unknown) => (await data())[String(key)],
      all: data,
      set: (key: unknown, value: unknown) => when(() => sendMain('extStorageSet', id, token, String(key), value)),
    },
  }
}

onMain('extMessage', (extId, msg) => {
  const link = links.get(extId)
  for (const fn of link?.listeners ?? []) safely(link!, () => fn(msg), 'qa.onMessage')
})
onMain('extClick', (extId, control) => {
  const link = links.get(extId)
  const fn = link?.clicks.get(control)
  if (link && fn) safely(link, fn, `кнопка «${control}»`)
})
onMain('extChange', (extId, control, value) => {
  const link = links.get(extId)
  const fn = link?.changes.get(control)
  if (link && fn) safely(link, () => fn(value), `кнопка «${control}»`)
})

contextBridge.executeInMainWorld({
  func: (api: unknown) => {
    Object.defineProperty(window, '__qaExt', { value: api, configurable: false, writable: false, enumerable: false })
  },
  args: [{ connect }],
})
