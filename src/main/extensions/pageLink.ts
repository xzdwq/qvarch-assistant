import { randomUUID } from 'node:crypto'
import type { WebContents } from 'electron'
import { extensionsFor, type BrowserExtension } from '../../shared/extensions/model'
import type { ExtAnswer } from '../../shared/browser/pageChannels'
import { pageEvalSyntaxError } from '../../shared/browser/pageEval'
import { LOG_LEVELS, type ExtLogLine } from '../../shared/extensions/workerProtocol'
import { toPage } from '../ipc/browserPageIpc'
import type { BackgroundHost } from './backgroundHost'
import type { ExtensionControls } from './extensionControls'
import type { ExtensionStore } from './extensionStore'
import { pageConsole } from './pageConsole'
import { pageTriggers } from './pageTriggers'

/** A line of a page script's console, at most this long. */
const LINE_MAX = 20_000

/** What the pages' link asks of the extensions' parts. */
export interface PageLinkDeps {
  store: ExtensionStore
  controls: ExtensionControls
  host: BackgroundHost
  /** The tab a page is (none — not one of the section's tabs). */
  tabOf(wc: WebContents): string | undefined
  /** A tab's page (none — no such tab, or asleep). */
  pageOf(tabId: string): WebContents | undefined
  log(extId: string, line: Omit<ExtLogLine, 'at'>): void
}

/**
 * An extension's page script wrapped: its `qa` — the link by the token issued with it and the page's triggers — and
 * its `console`, told to the extension's log too; its error — into that console.
 */
function wrapped(x: BrowserExtension, token: string): string {
  const name = x.name.replace(/['\\\n\r]/g, ' ')
  const link = `window.__qaExt ? window.__qaExt.connect(${JSON.stringify(x.id)}, ${JSON.stringify(token)}) : {}`
  // (its parts are made apart: the script sees `qa` and `console` only)
  const parts = `(({ log, ...own }) => { const c = (${pageConsole.toString()})(log); return [(${pageTriggers.toString()})(own, c), c] })(${link})`
  return `;(function (qa, console) {\ntry {\n${x.js}\n} catch (e) { console.error('[расширение «${name}»]', e) }\n})(...${parts})`
}

/**
 * The extensions on the section's pages: a page of their sites, ready, gets their CSS and their scripts — each script
 * with a token of its own for this page (a new page — new tokens: the old ones are worth nothing). What a page says
 * for an extension is taken only with its token; it goes to the extension's background, its buttons, its data.
 */
export class PageLink {
  /** The tokens issued to a page (its id → the extension's id → the token). */
  private readonly tokens = new Map<number, Map<string, string>>()

  constructor(private readonly deps: PageLinkDeps) {}

  /** A page ready: its tab's buttons put by the page before go; its extensions' CSS and scripts in. */
  apply(wc: WebContents): void {
    const tabId = this.deps.tabOf(wc)
    if (tabId) this.deps.controls.dropTab(tabId)
    if (!this.tokens.has(wc.id)) {
      const id = wc.id
      wc.once('destroyed', () => this.tokens.delete(id))
    }
    const issued = new Map<string, string>()
    this.tokens.set(wc.id, issued)
    for (const x of extensionsFor(this.deps.store.list(), wc.getURL())) {
      if (x.css.trim()) void wc.insertCSS(x.css).catch(() => undefined)
      if (!x.js.trim()) continue
      const token = randomUUID()
      issued.set(x.id, token)
      void wc.executeJavaScript(wrapped(x, token), true).catch(() => {
        const wrong = pageEvalSyntaxError(x.js)
        if (wrong) this.deps.log(x.id, { level: 'error', from: wc.getURL(), text: `Скрипт страницы не запущен: ${wrong}` })
      })
    }
  }
  /** The token is the one issued to this page for this extension (and the extension is still on). */
  private owns(wc: WebContents, extId: unknown, token: unknown): extId is string {
    return typeof extId === 'string' && typeof token === 'string' && this.tokens.get(wc.id)?.get(extId) === token && !!this.deps.store.get(extId)?.on
  }

  connect(wc: WebContents, extId: unknown, token: unknown): boolean {
    return this.owns(wc, extId, token)
  }
  storageOf(wc: WebContents, extId: unknown, token: unknown): Record<string, unknown> | null {
    return this.owns(wc, extId, token) ? this.deps.store.storage(extId) : null
  }
  /** A page script's message: to its background (with the tab and the address it came from). */
  fromPage(wc: WebContents, extId: unknown, token: unknown, msg: unknown): void {
    const tabId = this.deps.tabOf(wc)
    if (!this.owns(wc, extId, token) || !tabId) return
    this.deps.host.send(extId, { type: 'message', msg, from: { tabId, url: wc.getURL() } })
  }
  /** A page script's question: what its background answers. */
  async askFromPage(wc: WebContents, extId: unknown, token: unknown, msg: unknown): Promise<ExtAnswer> {
    const tabId = this.deps.tabOf(wc)
    if (!this.owns(wc, extId, token) || !tabId) return { error: 'расширение выключено или страница не его' }
    try {
      return { value: await this.deps.host.ask(extId, msg, { tabId, url: wc.getURL() }) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }
  /** A line of a page script's console. */
  pageLog(wc: WebContents, extId: unknown, token: unknown, level: unknown, text: unknown): void {
    const known = LOG_LEVELS.find((l) => l === level)
    if (!this.owns(wc, extId, token) || !known || typeof text !== 'string') return
    this.deps.log(extId, { level: known, from: wc.getURL(), text: text.slice(0, LINE_MAX) })
  }
  /** A page script's button of its tab (`spec` none — taken away). */
  pageControl(wc: WebContents, extId: unknown, token: unknown, id: unknown, spec: unknown): void {
    const tabId = this.deps.tabOf(wc)
    if (!this.owns(wc, extId, token) || !tabId) return
    if (spec === undefined) return this.deps.controls.remove(extId, id, tabId)
    if (!this.deps.controls.set(extId, id, spec, tabId)) this.deps.log(extId, { level: 'warn', from: wc.getURL(), text: `Кнопка «${String(id)}» не поставлена: неверный id или кнопок слишком много` })
  }
  /** A page script's value of its data: kept, its background told. */
  pageStorage(wc: WebContents, extId: unknown, token: unknown, key: unknown, value: unknown): void {
    if (!this.owns(wc, extId, token) || typeof key !== 'string') return
    if (!this.deps.store.setStorage(extId, key, value)) return this.deps.log(extId, { level: 'error', from: wc.getURL(), text: `Данные не сохранены: слишком много (ключ «${key}»)` })
    this.deps.host.send(extId, { type: 'storage', key, value })
  }

  /** A background's message to its page script in a tab (a page with no script of it — nothing). */
  toTab(extId: string, tabId: string, msg: unknown): void {
    const wc = this.deps.pageOf(tabId)
    if (wc && this.tokens.get(wc.id)?.has(extId)) toPage(wc, 'extMessage', extId, msg)
  }
  /** A button a page script put, clicked: its page told. */
  click(extId: string, controlId: string, tabId: string): void {
    const wc = this.deps.pageOf(tabId)
    if (wc && this.tokens.get(wc.id)?.has(extId)) toPage(wc, 'extClick', extId, controlId)
  }
  /** A value a page script's button turns, changed: its page told. */
  change(extId: string, controlId: string, tabId: string, value: number): void {
    const wc = this.deps.pageOf(tabId)
    if (wc && this.tokens.get(wc.id)?.has(extId)) toPage(wc, 'extChange', extId, controlId, value)
  }
}
