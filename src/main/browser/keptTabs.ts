import type { BrowserEmit, BrowserTab } from '../../shared/browser'
import { keptPlan, keptTabFor } from '../../shared/extensions/keptPages'
import { keepsPage, type BrowserExtension } from '../../shared/extensions/model'
import type { Tab } from './tab'

/** What of the browser the kept pages use. */
export interface KeptTabsHost {
  readonly tabs: Map<string, Tab>
  /** A tab made (`keptBy` — hidden, the extension's page in the background). */
  create(url?: string, opener?: string, keptBy?: string): BrowserTab
  go(id: string, url: string): void
  /** A tab asleep made again (its page loads where it was). */
  wake(t: Tab): void
  /** A tab closed for good (not hidden). */
  remove(id: string): void
  /** Its page off the screen (the renderer no longer lays it out). */
  unshow(id: string): void
  changed(): void
  readonly emit: BrowserEmit
  /** The extensions now. */
  extensions(): readonly BrowserExtension[]
  /** The extensions' buttons drawn again (a page's tab buttons go to the bar while it is hidden). */
  buttonsChanged(): void
}

/**
 * The sites the extensions keep open in the background: their pages are tabs not on the strip (never asleep, never
 * slowed down), shown as a tab on demand; a shown one closed by the person — back to the background, not closed.
 */
export class KeptTabs {
  /** The address each extension's page was opened at. */
  private readonly urls = new Map<string, string>()
  constructor(private readonly h: KeptTabsHost) {}

  /** The pages brought in line with the extensions (on start, after every change of the list). */
  sync(): void {
    const plan = keptPlan(this.h.extensions(), this.seen(), this.urls)
    for (const o of plan.open) {
      this.h.create(o.url, undefined, o.extId)
      this.urls.set(o.extId, o.url)
    }
    for (const a of plan.adopt) {
      const t = this.h.tabs.get(a.id)
      if (!t) continue
      t.t.keptBy = a.extId
      this.urls.set(a.extId, a.url)
    }
    // every kept page loaded and running (one asleep — a tab of the site that slept before it was taken — woken up:
    // the extension works on its page)
    for (const t of this.h.tabs.values()) if (t.t.keptBy) this.keepAwake(t)
    for (const id of plan.close) {
      this.forgetUrl(id)
      this.h.remove(id)
    }
    for (const id of plan.release) {
      const t = this.h.tabs.get(id)
      this.forgetUrl(id)
      if (t) delete t.t.keptBy
    }
    for (const g of plan.go) {
      const by = this.h.tabs.get(g.id)?.t.keptBy
      if (by) this.urls.set(by, g.url)
      this.h.go(g.id, g.url)
    }
    if (plan.release.length || plan.adopt.length) this.h.changed()
    if (plan.adopt.length) this.h.buttonsChanged()
  }
  /** A plain tab about to open at `url`: the site's page waiting in the background shown instead (none — undefined). */
  showFor(url: string): BrowserTab | undefined {
    const id = keptTabFor(url, this.seen())
    const t = id ? this.h.tabs.get(id) : undefined
    if (!t) return undefined
    t.t.hidden = false
    this.h.buttonsChanged()
    this.h.changed()
    return t.t
  }
  /** A shown kept page closed by the person: hidden again (true), its extension still keeping it; else — closed as any. */
  hides(t: Tab): boolean {
    const by = t.t.keptBy
    const x = by ? this.h.extensions().find((e) => e.id === by) : undefined
    if (!x || !keepsPage(x)) return false
    if (t.t.hidden) return true
    t.t.hidden = true
    this.h.unshow(t.t.id)
    this.h.buttonsChanged()
    this.h.changed()
    return true
  }
  /** An extension's page shown as a tab (the very page: nothing loads again, the music goes on). */
  show(extId: string): void {
    const t = [...this.h.tabs.values()].find((x) => x.t.keptBy === extId)
    if (!t) return
    if (t.t.hidden) {
      t.t.hidden = false
      this.h.buttonsChanged()
      this.h.changed()
    }
    this.h.emit('activate', { id: t.t.id })
  }
  /** Whether a tab is a page in the background now. */
  isHidden(tabId: string): boolean {
    return !!this.h.tabs.get(tabId)?.t.hidden
  }
  /** A kept page awake and never slowed down in the background. */
  private keepAwake(t: Tab): void {
    if (t.asleep) this.h.wake(t)
    const wc = t.view.webContents
    if (!wc.isDestroyed()) wc.setBackgroundThrottling(false)
  }
  private seen() {
    return [...this.h.tabs.values()].map((t) => ({ id: t.t.id, url: t.t.url, keptBy: t.t.keptBy, hidden: t.t.hidden }))
  }
  private forgetUrl(tabId: string): void {
    const by = this.h.tabs.get(tabId)?.t.keptBy
    if (by) this.urls.delete(by)
  }
}
