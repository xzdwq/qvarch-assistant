import type { BrowserWindow, WebContentsView } from 'electron'
import { snapInside } from '../../shared/browser/pageRoom'
import type { Box, BrowserHost, Rect, Tab } from './tab'

/** How long a page asked to take the keyboard waits to be shown, ms (a tab switched to shows at the next layout). */
const FOCUS_WAIT_MS = 1000

/**
 * Where the tabs' pages are: each a native view over the main window, put where the renderer says (the rest hidden).
 * What of the app opens over them is shown in the layer above them (shared/popLayer) — the pages stay as they are.
 */
export class PageLayout {
  private shownIds = new Set<string>()
  private lastRects: Rect[] = []

  constructor(
    private host: BrowserHost,
    /** The device mode's scale changed: told to the page. */
    private onScale: (t: Tab) => void,
  ) {}

  /** A tab's page is on the screen now. */
  isShown(id: string): boolean {
    return this.shownIds.has(id)
  }
  /** Where a tab's page is in the window while it is on the screen; else none. */
  boxOf(id: string): { x: number; y: number; width: number; height: number } | undefined {
    const t = this.host.tabs.get(id)
    return t && !t.asleep && this.shownIds.has(id) ? t.view.getBounds() : undefined
  }
  /** A tab's page to take the keyboard (its tab clicked): at once when shown, else as soon as the next layout shows it. */
  private focusWanted?: { id: string; until: number }
  focus(id: string): void {
    const t = this.host.tabs.get(id)
    if (!t) return
    if (!t.asleep && this.shownIds.has(id)) return void (this.focusWanted = undefined, t.view.webContents.focus())
    this.focusWanted = { id, until: Date.now() + FOCUS_WAIT_MS }
  }
  /** The page waited for, now on the screen: it takes the keyboard (asked long ago — not any more). */
  private focusIfWanted(): void {
    const w = this.focusWanted
    if (!w) return
    if (Date.now() > w.until) return void (this.focusWanted = undefined)
    const t = this.host.tabs.get(w.id)
    if (!t || t.asleep || !this.shownIds.has(w.id)) return
    this.focusWanted = undefined
    t.view.webContents.focus()
  }
  /** A tab closed (or its page made anew: shown again by the next layout). */
  forget(id: string): void {
    this.left(id)
    this.shownIds.delete(id)
  }
  /** A page on the screen leaves it: it rests from now (looked at for an hour, it does not sleep the minute it is left). */
  private left(id: string): void {
    const t = this.shownIds.has(id) ? this.host.tabs.get(id) : undefined
    if (t) t.usedAt = Date.now()
  }
  /** The pages put where the renderer said last (a page made anew goes to its place at once). */
  relayout(): void {
    this.layout(this.lastRects)
  }
  /** The main window (made again after it was closed for good): every page goes into it. */
  attach(win: BrowserWindow): void {
    for (const t of this.host.tabs.values()) {
      if (t.asleep) continue
      win.contentView.addChildView(t.view)
      t.view.setVisible(false)
      if (t.dev) {
        win.contentView.addChildView(t.dev)
        t.dev.setVisible(false)
      }
    }
    for (const id of this.shownIds) this.left(id)
    this.shownIds.clear()
  }
  /** Each view's corners as set last (set again only when they change). */
  private radii = new WeakMap<WebContentsView, number>()
  /** A view's corners: rounded where the renderer says (it reaches a rounded block's corner), else square. */
  private round(v: WebContentsView, radius: number | undefined): void {
    const r = typeof radius === 'number' && Number.isFinite(radius) ? Math.max(0, Math.round(radius)) : 0
    if (this.radii.get(v) === r) return
    this.radii.set(v, r)
    v.setBorderRadius(r)
  }
  /** Where the visible pages go (the renderer's rectangles); every other page hides. */
  layout(rects: Rect[]): void {
    this.lastRects = rects
    const want = new Set(rects.map((r) => r.id))
    const put = (v: WebContentsView, b: Box) => {
      v.setBounds(snapInside(b))
      this.round(v, b.radius)
    }
    for (const [id, t] of this.host.tabs) {
      const r = rects.find((x) => x.id === id)
      if (r && r.w > 1 && r.h > 1) {
        t.seen = Date.now()
        if (t.asleep) this.host.wake(t)
        put(t.view, r)
        // the device mode: the page drawn smaller to fit the pane
        if (t.t.device && r.scale && r.scale !== t.devScale) {
          t.devScale = r.scale
          this.onScale(t)
        }
        if (!this.shownIds.has(id)) t.view.setVisible(true)
      } else {
        this.left(id)
        if (this.shownIds.has(id) && !t.asleep) t.view.setVisible(false)
      }
      if (t.dev) {
        if (r?.dev && r.dev.w > 1 && r.dev.h > 1) {
          put(t.dev, r.dev)
          t.dev.setVisible(true)
        } else t.dev.setVisible(false)
      }
    }
    this.shownIds = new Set([...want].filter((id) => this.host.tabs.has(id)))
    this.focusIfWanted()
  }
}
