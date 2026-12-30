import type { BrowserWindow, WebContentsView } from 'electron'
import { PopFeed } from '../../shared/popFeed'
import type { PopBox, PopFrame, PopInput, PopStyles } from '../../shared/popLayer'
import { emit } from '../ipc/router'
import { createPopLayerView } from '../windows'
import { contentsOf } from './appContext'

/** How long a hidden layer waits for its page to tell the frame is drawn before it is shown anyway (ms). */
const REVEAL_WAIT_MS = 50

/**
 * The layer of the popovers over the browser's pages (shared/popLayer), main's side: one see-through view inside the
 * main window, the topmost of its views, made ready once the pages are shown (prepare); it stands exactly at the frame's box, in the window's
 * own coordinates (as the pages do — nothing rounded apart, nothing to follow when the window moves).
 *
 * Its place against what it draws: the frame is drawn for its box, so the view moves to a new place only once the
 * frame for it is drawn; growing in place it is made big enough at once and fitted when the frame is drawn — no
 * frame of a popover cut off or standing aside.
 *
 * The keyboard: the layer pressed takes it (as any view does) and keeps it while one works in it — its fields are
 * real, typed in there (pop/fields); the layer hidden gives it back to the window. What is done in the layer goes
 * back to the window.
 */
export class PopLayer {
  private view?: WebContentsView
  private owner?: BrowserWindow
  /** The frames and the window's styles, to the layer's page in order (shared/popFeed). */
  private feed = new PopFeed()
  private shown = false
  /** The view was shown once (from then on its page paints while hidden, and keeps what it last drew). */
  private seen = false
  /** The box the view stands at now. */
  private at?: PopBox
  /** The window's size the layer's page lays out in now. */
  private laidOut = ''
  /** Shown anyway when the page's «painted» is late (revealSoon). */
  private revealTimer?: ReturnType<typeof setTimeout>

  constructor(
    private mainDir: string,
    private ownerOf: () => BrowserWindow | undefined,
  ) {}

  /**
   * Made ready while the pages are shown (the browser's section opened): the view made, its page loaded, the window's
   * styles in it — the first popover over a page is drawn at once, not after a page and the app's styles load.
   */
  prepare(css: PopStyles): void {
    const owner = this.ownerOf()
    if (!owner || owner.isDestroyed()) return
    this.ensure(owner)
    this.sendStyles(this.feed.prepare(css))
  }
  /** The window's popovers over the pages as they are now. */
  show(frame: PopFrame): void {
    const owner = this.ownerOf()
    if (!owner || owner.isDestroyed()) return this.hide()
    const view = this.ensure(owner)
    this.layOut(frame.win)
    // (the topmost view: a page view added since would stand over it)
    const views = owner.contentView.children
    if (views[views.length - 1] !== view) owner.contentView.addChildView(view)
    const b = frame.box
    if (!this.shown) {
      this.place(b)
      this.shown = true
      // never seen yet — its page is see-through: shown at once. Seen before — its page holds the last popovers:
      // shown once this frame is drawn (a view seen once paints while hidden; one never seen does not paint)
      if (!this.seen) {
        view.setVisible(true)
        this.seen = true
      }
    } else if (this.at && this.at.x === b.x && this.at.y === b.y) this.place({ ...b, w: Math.max(b.w, this.at.w), h: Math.max(b.h, this.at.h) })
    this.send(this.feed.next(frame))
    if (!view.getVisible()) this.revealSoon()
    // a field of the popovers has the window's typing (focused on opening, reached by Tab): the keyboard to the
    // layer, where the field is real — only while the app is the one in use (nothing taken from another program)
    if (frame.focus && owner.isFocused() && !view.webContents.isFocused()) view.webContents.focus()
  }
  /** Nothing over the pages any more. */
  hide(): void {
    this.feed.clear()
    this.shown = false
    clearTimeout(this.revealTimer)
    const view = this.view
    if (!view || view.webContents.isDestroyed()) return
    // (it had the keyboard: back to the window, as a closed popover gives it)
    const had = view.webContents.isFocused()
    view.setVisible(false)
    if (had && this.owner && !this.owner.isDestroyed()) contentsOf(this.owner)?.focus()
  }
  /** The keyboard given back to the window, if the layer has it (pressed, not typed in); it has not — false. */
  yieldKeyboard(): boolean {
    const view = this.view
    if (!view || view.webContents.isDestroyed() || !view.webContents.isFocused()) return false
    if (this.owner && !this.owner.isDestroyed()) contentsOf(this.owner)?.focus()
    return true
  }
  /** What the layer's page did or saw. */
  input(i: PopInput): void {
    if (i.kind === 'painted') return this.painted(i.seq)
    const owner = this.owner
    if (!owner || owner.isDestroyed()) return
    emit(contentsOf(owner), 'onPopLayerInput', i)
  }
  /** Whether a message came from the layer's own page. */
  isLayer(wc: Electron.WebContents): boolean {
    return !!this.view && !this.view.webContents.isDestroyed() && this.view.webContents === wc
  }

  /**
   * The layer's page lays out in the window's size, not its own box: a popover's sizes by the window (60vh), the
   * window's media queries — as in the window; only the part at the box is seen.
   */
  private layOut(win: PopFrame['win']): void {
    const wc = this.view?.webContents
    const key = `${win.w}x${win.h}`
    if (!wc || wc.isDestroyed() || this.laidOut === key) return
    this.laidOut = key
    const size = { width: win.w, height: win.h }
    wc.enableDeviceEmulation({ screenPosition: 'desktop', screenSize: size, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: 0, viewSize: size, scale: 1 })
  }
  private send(frame: PopFrame | undefined): void {
    const view = this.view
    if (frame && view && !view.webContents.isDestroyed()) emit(view.webContents, 'onPopLayerFrame', frame)
  }
  private sendStyles(css: PopStyles | undefined): void {
    const view = this.view
    if (css && view && !view.webContents.isDestroyed()) emit(view.webContents, 'onPopLayerStyles', css)
  }
  /** The frame is drawn: the view at its box exactly — and seen, if it was not yet (no old popover flashes). */
  private painted(seq: number): void {
    const frame = this.feed.current()
    if (!this.shown || frame?.seq !== seq) return
    this.reveal()
  }
  /** Seen at the current frame's box. */
  private reveal(): void {
    clearTimeout(this.revealTimer)
    const frame = this.feed.current()
    if (!this.shown || !frame) return
    this.place(frame.box)
    if (this.view && !this.view.getVisible()) this.view.setVisible(true)
  }
  /**
   * A hidden view gets no frames to draw in: its page's «painted» comes about a second late (Chromium's slow clock
   * for a view not shown) and the popover stood under the page meanwhile. Not told by then — shown anyway (its page
   * has the frame by then; at worst the last popovers show for a frame).
   */
  private revealSoon(): void {
    clearTimeout(this.revealTimer)
    this.revealTimer = setTimeout(() => this.reveal(), REVEAL_WAIT_MS)
  }
  private place(b: PopBox): void {
    if (!this.view || (this.at && this.at.x === b.x && this.at.y === b.y && this.at.w === b.w && this.at.h === b.h)) return
    this.at = b
    this.view.setBounds({ x: b.x, y: b.y, width: b.w, height: b.h })
  }
  private ensure(owner: BrowserWindow): WebContentsView {
    if (this.view && !this.view.webContents.isDestroyed() && this.owner === owner) return this.view
    this.owner = owner
    this.feed.reset()
    this.shown = false
    this.seen = false
    this.at = undefined
    this.laidOut = ''
    const view = (this.view = createPopLayerView(this.mainDir))
    view.setVisible(false)
    owner.contentView.addChildView(view)
    const wc = view.webContents
    // (loaded — or loaded again: its styles are given anew, then the frame to show, if any)
    wc.on('did-finish-load', () => {
      // (a page loaded anew lays out anew)
      this.laidOut = ''
      const { css, frame } = this.feed.pageLoaded()
      this.sendStyles(css)
      if (frame) this.layOut(frame.win)
      this.send(frame)
    })
    owner.once('closed', () => {
      if (!wc.isDestroyed()) wc.close()
      if (this.view === view) this.view = undefined
    })
    return view
  }
}
