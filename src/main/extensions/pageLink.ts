import { randomUUID } from 'node:crypto'
import type { WebContents } from 'electron'
import { extensionsFor, type BrowserExtension } from '../../shared/extensions/model'
import type { ExtLogLine } from '../../shared/extensions/workerProtocol'
import { toPage } from '../ipc/browserPageIpc'
import type { BackgroundHost } from './backgroundHost'
import type { ExtensionControls } from './extensionControls'
import type { ExtensionStore } from './extensionStore'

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

/** An extension's page script wrapped: its `qa` linked by the token issued with it; its error — into the console. */
function wrapped(x: BrowserExtension, token: string): string {
  const name = x.name.replace(/['\\\n\r]/g, ' ')
  return `;(function (qa) {\ntry {\n${x.js}\n} catch (e) { console.error('[расширение «${name}»]', e) }\n})(window.__qaExt && window.__qaExt.connect(${JSON.stringify(x.id)}, ${JSON.stringify(token)}))`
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
      void wc.executeJavaScript(wrapped(x, token), true).catch(() => undefined)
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
