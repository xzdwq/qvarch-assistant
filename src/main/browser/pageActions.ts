import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserTab } from '../../shared/browser/tabs'
import type { NavAction } from '../../shared/browser/constants'
import { parseLocator } from '../../shared/browser/locator'
import { clipText } from '../../shared/agent/clip'
import type { Browser } from '../browser'
import type { Tab } from './tab'
import { pageActScript } from './pageFind'

/** What a page answers an action with. */
type ActOut = { ok: string } | { error: string }
const NAV: Record<string, NavAction> = { back: 'back', forward: 'fwd', reload: 'reload' }

/**
 * An agent's hands in the built-in browser: the tabs, a tab taken somewhere, its page read, clicked, typed in, shot,
 * a script run on it. A tab by its id, else the one the person looked at last. Nothing is brought to the front: the
 * page acts in its own tab, the window stays where it is.
 */
export class PageActions {
  constructor(
    private readonly browser: Browser,
    /** Where the shots are kept. */
    private readonly shotsDir: string,
  ) {}

  tabs(): BrowserTab[] {
    return this.browser.list()
  }
  /** The tab asked for (awake), else the one seen last. */
  private tab(id?: string): Tab {
    const t = id ? this.browser.tabs.get(id) : [...this.browser.tabs.values()].sort((a, b) => b.seen - a.seen)[0]
    if (!t) throw new Error(id ? `Нет вкладки ${id} — список: browser_tabs` : 'Во встроенном браузере нет вкладок — открой адрес (browser_go)')
    this.browser.wake(t)
    return t
  }
  /** Its page settled (loads done), up to a few seconds. */
  private async settled(t: Tab): Promise<void> {
    const wc = t.view.webContents
    if (!wc.isLoading()) return
    await new Promise<void>((done) => {
      const timer = setTimeout(done, 15_000)
      wc.once('did-stop-loading', () => (clearTimeout(timer), done()))
    })
  }
  private async act(t: Tab, locator: string, act: 'click' | 'focus'): Promise<string> {
    await this.settled(t)
    const out = (await t.view.webContents.executeJavaScript(pageActScript(parseLocator(locator), act), true)) as ActOut
    if ('error' in out) throw new Error(out.error)
    return out.ok
  }

  /** A tab taken to an address (none given — a new tab), or back / forward / reloaded. */
  async go(target: string, tabId?: string): Promise<BrowserTab> {
    const nav = NAV[target]
    if (nav) {
      const t = this.tab(tabId)
      this.browser.nav(t.t.id, nav)
      await this.settled(t)
      return t.t
    }
    if (!/^https?:\/\//i.test(target)) throw new Error('Только http(s) адреса')
    const t = tabId ? this.tab(tabId) : this.browser.tabs.get(this.browser.create(target).id)!
    if (tabId) this.browser.go(t.t.id, target)
    await new Promise((r) => setTimeout(r, 300))
    await this.settled(t)
    return t.t
  }
  /** The page's visible text, a part from `offset`. */
  async text(tabId?: string, offset = 0): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const wc = t.view.webContents
    const body = String(await wc.executeJavaScript('document.body ? document.body.innerText : ""', true))
    return `Страница: ${wc.getTitle()} — ${wc.getURL()}\n\n${clipText(body, offset)}`
  }
  async click(locator: string, tabId?: string): Promise<string> {
    return `Нажато: ${await this.act(this.tab(tabId), locator, 'click')}`
  }
  /** A field typed in (what was in it replaced), Enter pressed after it when asked. */
  async type(locator: string, text: string, submit: boolean, tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    const what = await this.act(t, locator, 'focus')
    const wc = t.view.webContents
    await wc.insertText(text)
    if (submit) for (const type of ['keyDown', 'char', 'keyUp'] as const) wc.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Enter' })
    return `Введено в ${what}${submit ? ' и нажат Enter' : ''}`
  }
  /** The page as a picture, kept in a file: its path. */
  async shot(tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const img = await t.view.webContents.capturePage()
    if (img.isEmpty()) throw new Error('Страница не нарисована (вкладка не показывалась) — открой её в разделе «Браузер» (app_open)')
    mkdirSync(this.shotsDir, { recursive: true })
    const file = join(this.shotsDir, `shot-${Date.now()}.png`)
    writeFileSync(file, img.toPNG())
    return file
  }
  /** A script run on the page: what it returned (as JSON). */
  async eval(js: string, tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    await this.settled(t)
    const v: unknown = await t.view.webContents.executeJavaScript(`(async () => { ${js} })()`, true)
    return v === undefined ? 'Выполнено (ничего не вернуло)' : clipText(typeof v === 'string' ? v : JSON.stringify(v, null, 1))
  }
}
