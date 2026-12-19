/// <reference lib="dom" />
import { contextBridge } from 'electron'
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
}
const links = new Map<string, Link>()

/** A call of the page's script: its error into the page's console, never into the link. */
function safely(fn: () => unknown, what: string): void {
  try {
    const r = fn()
    if (r instanceof Promise) r.catch((e) => console.error(`[расширение] ${what}:`, e))
  } catch (e) {
    console.error(`[расширение] ${what}:`, e)
  }
}

/** An extension's `qa` for its page script. */
function connect(rawId: unknown, rawToken: unknown) {
  const id = String(rawId)
  const token = String(rawToken)
  const link: Link = { ok: askMain('extConnect', id, token).catch(() => false), listeners: [], clicks: new Map(), changes: new Map() }
  void link.ok.then((ok) => ok && links.set(id, link))
  const when = (fn: () => void) => void link.ok.then((ok) => ok && fn())
  const data = async () => ((await link.ok) ? ((await askMain('extStorage', id, token).catch(() => null)) ?? {}) : {})
  return {
    /** A message to its background: `ext.onMessage(fn)` there. */
    send: (msg: unknown) => when(() => sendMain('extSend', id, token, msg)),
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
  for (const fn of links.get(extId)?.listeners ?? []) safely(() => fn(msg), 'qa.onMessage')
})
onMain('extClick', (extId, control) => {
  const fn = links.get(extId)?.clicks.get(control)
  if (fn) safely(fn, `кнопка «${control}»`)
})
onMain('extChange', (extId, control, value) => {
  const fn = links.get(extId)?.changes.get(control)
  if (fn) safely(() => fn(value), `кнопка «${control}»`)
})

contextBridge.executeInMainWorld({
  func: (api: unknown) => {
    Object.defineProperty(window, '__qaExt', { value: api, configurable: false, writable: false, enumerable: false })
  },
  args: [{ connect }],
})
