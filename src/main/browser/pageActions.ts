import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { WebContents } from 'electron'
import { browserId, type BrowserTab } from '../../shared/browser/tabs'
import { AGENT_NAV, type NavAction } from '../../shared/browser/constants'
import { parseKeyPress } from '../../shared/browser/inputKeys'
import type { PageChanges, ScrollTo } from '../../shared/browser/pageAgent'
import { pageChangesText, scrolledText } from '../../shared/browser/pageAgentText'
import { clipText } from '../../shared/agent/clip'
import { pageEvalCode, pageEvalSyntaxError, pageEvalText, type PageEvalOut } from '../../shared/browser/pageEval'
import type { Browser } from '../browser'
import type { Tab } from './tab'
import { AgentSession, askPage, sizedForAgent, type MouseButton } from './agentSession'

const NAV: Record<string, NavAction> = AGENT_NAV
/** How long a page is waited for at most. */
const LOAD_WAIT_MS = 15_000
/** How many of the agent's shots are kept on disk. */
const SHOTS_KEPT = 50
/** An action's page let settle: its DOM quiet this long, all of it at most this long, ms. */
const SETTLE = { quietMs: 400, maxMs: 8000 } as const
/** Rounds of scrolling to the end at most (each — what came loaded meanwhile). */
const SCROLL_ROUNDS = 12
/** A pause after a scroll for what it starts loading, ms. */
const SCROLL_PAUSE_MS = 400
/** A wait for a text / an element, seconds: by default, at most. */
export const PAGE_WAIT_SEC = { def: 10, max: 60 } as const
/** A key pressed again at most (a list walked by ArrowDown). */
export const KEY_TIMES_MAX = 20
/** How long a page is given to read itself, ms (a big page takes a moment). */
const READ_MS = 20_000
/** The world an agent's script runs in when the page forbids its own (apart from the preload's). */
const EVAL_WORLD = 1001

/**
 * A page's load ended: stopped loading (done or failed), its contents gone, or — `inPage` — moved within itself (an
 * anchor, history API: no load at all); at most `LOAD_WAIT_MS`. Every listener is taken off however it ends.
 */
function loadEnd(wc: WebContents, inPage: boolean): Promise<void> {
  return new Promise<void>((done) => {
    if (wc.isDestroyed()) return done()
    const finish = (): void => {
      clearTimeout(timer)
      wc.off('did-stop-loading', finish)
      wc.off('destroyed', finish)
      wc.off('did-navigate-in-page', movedInPage)
      done()
    }
    const movedInPage = (_e: unknown, _url: string, isMainFrame: boolean): void => {
      if (isMainFrame) finish()
    }
    const timer = setTimeout(finish, LOAD_WAIT_MS)
    wc.on('did-stop-loading', finish)
    wc.on('destroyed', finish)
    if (inPage) wc.on('did-navigate-in-page', movedInPage)
  })
}

/**
 * An agent's hands in the built-in browser: the tabs, a tab taken somewhere, its page read as structured text, its
 * elements pressed, hovered, typed in, keys pressed, scrolled, waited for — as a person does it (real input), each
 * action answered with what it changed. A tab by its id, else the one the person looked at last. Nothing is brought
 * to the front: the page acts in its own tab, the window stays where it is.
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
  /** The address of the tab asked for, else of the one seen last (nothing woken: only its address is read). */
  urlOf(tabId?: string): string {
    const t = tabId ? this.browser.tabs.get(tabId) : [...this.browser.tabs.values()].sort((a, b) => b.seen - a.seen)[0]
    if (!t) throw new Error(tabId ? `Нет вкладки ${tabId} — список: browser_tabs` : 'Во встроенном браузере нет вкладок — укажи url')
    return t.t.url
  }
  /** The tab asked for (awake), else the one seen last. */
  private tab(id?: string): Tab {
    const t = id ? this.browser.tabs.get(id) : [...this.browser.tabs.values()].sort((a, b) => b.seen - a.seen)[0]
    if (!t) throw new Error(id ? `Нет вкладки ${id} — список: browser_tabs` : 'Во встроенном браузере нет вкладок — открой адрес (browser_go)')
    this.browser.wake(t)
    // (worked in: it does not fall asleep between the agent's actions — nor becomes the one the person looked at last)
    t.usedAt = Date.now()
    return t
  }
  /** Its page settled (loads done), up to a few seconds. */
  private async settled(t: Tab): Promise<void> {
    const wc = t.view.webContents
    if (wc.isLoading()) await loadEnd(wc, false)
  }
  /**
   * Settled and answering: a page busy with a script of its own takes no input and runs no script — said at once, not
   * waited for till it is free (it may never be).
   */
  private async answering(t: Tab): Promise<void> {
    await this.settled(t)
    await askPage(t.view.webContents, { op: 'here' })
  }
  /**
   * A navigation just asked for waited for: the page loaded (or failed), or moved within itself; then settled. The
   * listeners are put on in the same tick as the navigation is asked — its events come later, none is missed.
   */
  private async navigated(t: Tab, wc: WebContents): Promise<void> {
    await loadEnd(wc, true)
    // (its view made anew meanwhile — a page restarted: that one waited for too)
    await this.settled(t)
  }

  /**
   * A tab taken to an address (none given — a new tab), or back / forward / reloaded (with its cache or without): the
   * tab as its page is now (a page with no title of its own — a text file — keeps no old title).
   */
  async go(target: string, tabId?: string): Promise<BrowserTab> {
    const t = await this.goTab(target, tabId)
    const wc = t.view.webContents
    return { ...t.t, url: wc.getURL() || t.t.url, title: wc.getTitle() || wc.getURL() || t.t.title }
  }
  private async goTab(target: string, tabId?: string): Promise<Tab> {
    const nav = NAV[target]
    if (nav) {
      const t = this.tab(tabId)
      const h = t.view.webContents.navigationHistory
      // (no page to go back / forward to: nothing happens, nothing to wait for)
      const can: Partial<Record<NavAction, boolean>> = { back: h.canGoBack(), fwd: h.canGoForward() }
      const moves = can[nav] ?? true
      this.browser.nav(t.t.id, nav)
      if (moves) await this.navigated(t, t.view.webContents)
      return t
    }
    if (!/^https?:\/\//i.test(target)) throw new Error('Только http(s) адреса')
    if (tabId) {
      const t = this.tab(tabId)
      this.browser.go(t.t.id, target)
      await this.navigated(t, t.view.webContents)
      return t
    }
    const known = new Set(this.browser.tabs.keys())
    const t = this.browser.tabs.get(this.browser.create(target).id)!
    // (the site already open in the background is shown as it is: no navigation started)
    if (known.has(t.t.id)) await this.settled(t)
    else await this.navigated(t, t.view.webContents)
    return t
  }

  /** The page (a part of it: `within`; its alike elements one record each: `each`) as structured text, from `offset`. */
  async read(o: { within?: string; each?: string; offset?: number; tabId?: string }): Promise<string> {
    const t = this.tab(o.tabId)
    await this.settled(t)
    sizedForAgent(t)
    const wc = t.view.webContents
    const r = await askPage(wc, { op: 'read', ...(o.within ? { within: o.within } : {}), ...(o.each ? { each: o.each } : {}) }, READ_MS)
    const part = [o.within ? `часть: ${o.within}` : '', o.each ? `по одному: ${o.each}` : ''].filter(Boolean).join(' · ')
    return `Страница: ${wc.getTitle()} — ${wc.getURL()}${part ? ` (${part})` : ''}\n\n${clipText(String(r.text), o.offset ?? 0)}`
  }

  /** An agent's action on a tab's page: the page settled first, the session (input, network) put back after. */
  private async inSession<T>(tabId: string | undefined, work: (s: AgentSession) => Promise<T>): Promise<T> {
    const t = this.tab(tabId)
    await this.answering(t)
    const s = await AgentSession.open(this.browser, t)
    try {
      return await work(s)
    } finally {
      await s.close()
      // (a long wait over: the rest is counted from its end)
      t.usedAt = Date.now()
    }
  }
  /**
   * An action watched: what the page shows kept, the action done (it says what it did), the page let settle — its
   * requests, its DOM — and what changed said; a new page opened by it — that page named.
   */
  private async watched(s: AgentSession, act: () => Promise<string>, target?: string): Promise<string> {
    const id = browserId()
    await s.ask({ op: 'mark', id })
    s.acted()
    const did = await act()
    const start = Date.now()
    const pending = await s.networkQuiet(SETTLE.maxMs)
    if (s.navigated) await this.settled(s.tab)
    const left = Math.max(1000, SETTLE.maxMs - (Date.now() - start))
    let c: PageChanges | undefined
    try {
      c = await s.ask({ op: 'changes', id, quietMs: SETTLE.quietMs, maxMs: left, ...(target ? { target } : {}) }, left + 3000)
    } catch (e) {
      // (the action is done all the same: called failed, it would be done again)
      if (!s.navigated) return `${did}\nЧто изменилось, прочитать не удалось (${e instanceof Error ? e.message : String(e)}) — не повторяй действие, посмотри страницу (page_look)`
      // (a new document has no mark: the action opened a page)
    }
    if (!c) return `${did}\nОткрылась страница: ${s.wc.getTitle()} — ${s.wc.getURL()} (прочитай её: page_read)`
    return `${did}\n${pageChangesText(c, { pending })}`
  }
  /** The element pointed at; something over it — refused, named (the press would go to that). */
  private async target(s: AgentSession, locator: string): Promise<{ x: number; y: number; what: string }> {
    const tg = await s.ask({ op: 'target', locator })
    if (!Number.isFinite(tg.x) || !Number.isFinite(tg.y)) throw new Error('Страница не сказала, где элемент')
    if (tg.covered) throw new Error(`${tg.what} перекрыт: ${tg.covered} — нажатие попало бы в него. Закрой его (page_press Escape) или действуй в нём`)
    return tg
  }

  /** A press on an element, as a person's (the pointer moved there, pressed, let go): what it changed. */
  click(locator: string, o: { button?: MouseButton; double?: boolean; tabId?: string } = {}): Promise<string> {
    return this.inSession(o.tabId, async (s) => {
      const tg = await this.target(s, locator)
      const how = [o.button && o.button !== 'left' ? `${o.button === 'right' ? 'правой' : 'средней'} кнопкой` : '', o.double ? 'дважды' : ''].filter(Boolean).join(', ')
      return this.watched(s, async () => {
        await s.click(tg.x, tg.y, o.button ?? 'left', o.double ? 2 : 1)
        return `Нажато${how ? ` (${how})` : ''}: ${tg.what}`
      })
    })
  }
  /** The pointer put over an element (a hint, a menu on hover): what showed up, its own hint (title) too. */
  hover(locator: string, tabId?: string): Promise<string> {
    return this.inSession(tabId, async (s) => {
      const tg = await this.target(s, locator)
      return this.watched(
        s,
        async () => {
          await s.move(tg.x, tg.y)
          return `Наведено: ${tg.what}`
        },
        locator,
      )
    })
  }
  /** A field typed in (what was in it replaced), Enter pressed after it when asked; a <select> — its option picked. */
  type(locator: string, text: string, submit: boolean, tabId?: string): Promise<string> {
    return this.inSession(tabId, (s) =>
      this.watched(s, async () => {
        const f = await s.ask({ op: 'focus', locator, choose: text })
        if (f.chose !== undefined) return `Выбрано в ${f.what}: «${f.chose}»`
        await s.insertText(text)
        const enter = parseKeyPress('Enter')
        if (submit && !('error' in enter)) await s.key(enter)
        return `Введено в ${f.what}${submit ? ' и нажат Enter' : ''}`
      }),
    )
  }
  /** A key (a combination) pressed `times` times — where the focus is, or in an element focused first. */
  press(keys: string, o: { locator?: string; times?: number; tabId?: string } = {}): Promise<string> {
    const k = parseKeyPress(keys)
    if ('error' in k) return Promise.reject(new Error(k.error))
    const times = Math.min(KEY_TIMES_MAX, Math.max(1, Math.floor(o.times ?? 1)))
    return this.inSession(o.tabId, (s) =>
      this.watched(s, async () => {
        const where = o.locator ? ` в ${(await s.ask({ op: 'focus', locator: o.locator, keep: true })).what}` : ''
        for (let i = 0; i < times; i++) await s.key(k)
        return `Нажата клавиша ${keys}${times > 1 ? ` ×${times}` : ''}${where}`
      }),
    )
  }
  /**
   * The page (or the box an element is in) scrolled; to the bottom — again while more comes loaded (a lazy list); an
   * element with no `to` — brought into view.
   */
  scroll(o: { locator?: string; to?: ScrollTo; tabId?: string } = {}): Promise<string> {
    return this.inSession(o.tabId, (s) =>
      this.watched(s, async () => {
        const cmd = { op: 'scroll' as const, ...(o.locator ? { locator: o.locator } : {}), ...(o.to ? { to: o.to } : {}) }
        let r = await s.ask(cmd)
        let loads = 0
        for (let i = 1; o.to === 'bottom' && i < SCROLL_ROUNDS; i++) {
          await s.networkQuiet(4000)
          await new Promise((done) => setTimeout(done, SCROLL_PAUSE_MS))
          const next = await s.ask(cmd)
          const grew = next.height > r.height
          r = next
          if (grew) loads++
          else if (next.atEnd) break
        }
        return `${scrolledText(r)}${loads ? ` — подгружалось ${loads} раз` : ''}`
      }),
    )
  }
  /** Until a text / an element is there (or gone), at most `sec`; neither — until the page settles (what changed said). */
  wait(o: { text?: string; locator?: string; gone?: boolean; sec?: number; tabId?: string }): Promise<string> {
    const sec = Math.min(PAGE_WAIT_SEC.max, Math.max(1, o.sec ?? PAGE_WAIT_SEC.def))
    return this.inSession(o.tabId, async (s) => {
      if (!o.text && !o.locator) return this.watched(s, async () => 'Подождал, пока страница успокоится')
      const what = o.text ? `текст «${o.text}»` : `элемент ${o.locator}`
      const w = await s.ask({ op: 'wait', ...(o.text ? { text: o.text } : {}), ...(o.locator ? { locator: o.locator } : {}), gone: !!o.gone, maxMs: sec * 1000 }, sec * 1000 + 3000)
      if (!w.ok) return `Не дождался за ${sec} с: ${what} ${o.gone ? 'всё ещё на странице' : 'не появился'}`
      const pending = await s.networkQuiet(3000)
      return `Дождался за ${(w.ms / 1000).toFixed(1)} с: ${what} ${o.gone ? 'исчез' : 'есть'}${pending ? ` (идут запросы: ${pending})` : ''}`
    })
  }

  /** The page as a picture, kept in a file: its path (a hidden tab — drawn by the protocol). */
  async shot(tabId?: string): Promise<string> {
    const t = this.tab(tabId)
    await this.answering(t)
    const img = await t.view.webContents.capturePage()
    const png = img.isEmpty() ? await this.inSession(tabId, (s) => s.screenshot()) : img.toPNG()
    if (!png) throw new Error('Страница не нарисована (вкладка не показывалась, а её инструменты разработчика заняты) — открой её в разделе «Браузер» (app_open)')
    await mkdir(this.shotsDir, { recursive: true })
    const file = join(this.shotsDir, `shot-${Date.now()}.png`)
    await writeFile(file, png)
    await this.dropOldShots()
    return file
  }
  /** Only the latest shots kept (a turn reads its own right after taking it; old ones are of no use). */
  private async dropOldShots(): Promise<void> {
    const names = (await readdir(this.shotsDir).catch(() => [] as string[])).filter((n) => /^shot-\d+\.png$/.test(n))
    if (names.length <= SHOTS_KEPT) return
    // (named by the time taken: by number — oldest first)
    const old = names.sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5))).slice(0, names.length - SHOTS_KEPT)
    await Promise.all(old.map((n) => rm(join(this.shotsDir, n), { force: true }).catch(() => undefined)))
  }
  /**
   * A script run on the page: what it returned (as JSON) or what it threw. A page that forbids its own scripts (a
   * sandboxing CSP) — run in a world of its own: the DOM seen, the page's variables not.
   */
  async eval(js: string, tabId?: string): Promise<string> {
    const bad = pageEvalSyntaxError(js)
    if (bad) throw new Error(`Ошибка синтаксиса в скрипте: ${bad}`)
    const t = this.tab(tabId)
    await this.answering(t)
    const wc = t.view.webContents
    const code = pageEvalCode(js)
    const ran = await wc.executeJavaScript(code, true).then(
      (out: PageEvalOut) => ({ out, apart: false }),
      async () => ({ out: (await wc.executeJavaScriptInIsolatedWorld(EVAL_WORLD, [{ code }], true)) as PageEvalOut, apart: true }),
    )
    const said = clipText(pageEvalText(ran.out))
    return ran.apart ? `${said}\n(страница запрещает свои скрипты — выполнено отдельно: DOM виден, переменные страницы нет)` : said
  }
}
