import { Menu, screen, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { Bookmark, BrowserEmit } from '../../shared/browser'
import { folderItemMenu, folderPopupBounds, nativeFolderMenu, screenToPage, type FolderAnchor, type FolderMenuPick, type NativeFolderEntry } from '../../shared/browser/bookmarkMenu'
import { findBookmark, moveBookmark, type BookmarkPlace } from '../../shared/browser/bookmarkTree'
import { windowLook } from '../../shared/theme'
import type { PublicSettings } from '../../shared/types'
import { emit } from '../ipc/router'
import { createFolderPopupWindow } from '../windows'

/** How long the popup's page may take to draw a folder before the folder is shown as a native menu instead. */
const POPUP_ANSWER_MS = 1500

/**
 * The folder shown and the one waiting for its pick: `at` — the chip's box in the main window, `anchor` — on the
 * screen; `native` — shown as a native menu (the popup's page did not answer).
 */
type Showing = { id: string; at: FolderAnchor; anchor: FolderAnchor; seq: number; done: (pick?: FolderMenuPick) => void; native?: boolean; timer?: ReturnType<typeof setTimeout> }

/** A native menu's entries made into Electron's, a click giving its pick (Ctrl / Shift — in a new tab). */
function nativeItems(list: NativeFolderEntry[], pick: (p: FolderMenuPick) => void): MenuItemConstructorOptions[] {
  return list.map((e): MenuItemConstructorOptions => {
    if (e === '-') return { type: 'separator' }
    const label = e.label.replace(/&/g, '&&')
    if ('sub' in e) return { label, submenu: nativeItems(e.sub, pick) }
    if ('disabled' in e) return { label, enabled: false }
    return { label, click: (_i, _w, ev) => pick({ ...e.pick, ...(ev.ctrlKey || ev.shiftKey ? { newTab: true } : {}) }) }
  })
}

/**
 * A bookmark folder's contents under its chip, as a browser shows them: a window of its own over the main one (over
 * the pages too), its page the rows — the sites' icons, deeper folders opened inside, scrolled when long; the wheel's
 * click — a new tab; a right-click — the item's native menu; rows dragged — moved. One window, made ready when the
 * bar is shown and kept hidden: a folder opens at once. Shown only once its rows are drawn and it is placed (no old
 * rows, no jump). Closed by a pick, Esc, or a click anywhere else (it loses the focus); the pick goes to the window.
 *
 * Its page's process gone (the system's protection stopping it) — the window made anew for the next folder; the page
 * not answering in time — the folder shown as a native menu (no page of its own: the bookmarks reachable always).
 */
export class FolderPopup {
  private win?: BrowserWindow
  private loaded: Promise<void> = Promise.resolve()
  private showing?: Showing
  private seq = 0
  /** An item's right-click menu is open (the popup keeps it: its blur then is not a click elsewhere). */
  private menuOpen = false
  private ground = windowLook(undefined, true).bg

  constructor(
    private readonly mainDir: string,
    private readonly main: () => BrowserWindow | undefined,
    private readonly tree: { get: () => Bookmark[]; set: (list: Bookmark[]) => void },
    private readonly emit: BrowserEmit,
  ) {}

  /** The settings changed: told to the page, kept loaded between folders (its theme follows them). */
  settingsChanged(s: PublicSettings): void {
    if (this.win && !this.win.isDestroyed()) emit(this.win.webContents, 'onSettings', s)
  }

  /** The window's ground (the user's theme changed): what shows before its page paints. */
  setGround(bg: string): void {
    this.ground = bg
    if (this.win && !this.win.isDestroyed()) this.win.setBackgroundColor(bg)
  }

  /** The window made and its page loaded, ahead of the first folder. */
  prepare(): void {
    this.ensure()
  }

  /** The popup's own page (its messages are taken from it only). */
  isPage(wc: Electron.WebContents): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.webContents === wc
  }

  /** A folder opened by its chip (its box in the main window): the pick once closed; the same chip again — closed. */
  open(id: string, at: FolderAnchor): Promise<FolderMenuPick | undefined> {
    if (this.showing?.id === id) return Promise.resolve(void this.close())
    this.close()
    const parent = this.main()
    if (!parent || parent.isDestroyed() || !this.folder(id)) return Promise.resolve(undefined)
    const win = this.ensure()
    const c = parent.getContentBounds()
    const anchor = { x: c.x + at.x, top: c.y + at.top, bottom: c.y + at.bottom }
    return new Promise((done) => {
      const s: Showing = { id, at, anchor, seq: ++this.seq, done }
      this.showing = s
      if (!win) return this.showNative(s)
      s.timer = setTimeout(() => this.showing === s && !s.native && this.showNative(s), POPUP_ANSWER_MS)
      void this.loaded.then(() => this.showing === s && !s.native && this.send(true))
    })
  }

  /** The page drew the rows (for its showing `seq`): placed by the chip, shown — focused, for its keys. */
  sized(seq: number, w: number, h: number): void {
    const s = this.showing
    const win = this.win
    // (shown as a native menu meanwhile — the page's late answer is not taken)
    if (!s || s.seq !== seq || s.native || !win || win.isDestroyed()) return
    clearTimeout(s.timer)
    const work = screen.getDisplayNearestPoint({ x: Math.round(s.anchor.x), y: Math.round(s.anchor.bottom) }).workArea
    win.setBounds(folderPopupBounds(s.anchor, { w, h }, work))
    if (!win.isVisible()) win.show()
    win.focus()
  }

  /** Closed — with a pick, or none. */
  close(pick?: FolderMenuPick): void {
    const s = this.showing
    this.showing = undefined
    if (s) clearTimeout(s.timer)
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) this.win.hide()
    s?.done(pick)
  }

  /** A pick done with the popup left open (the wheel's click): the window does it now. */
  pickKept(pick: FolderMenuPick): void {
    if (this.showing && !this.showing.native) this.emit('folderPick', pick)
  }

  /** An item's right-click menu (none — the empty place) inside the folder `here`: its pick closes the popup. */
  itemMenu(id: string, here: string): void {
    const win = this.win
    if (!this.showing || !win || win.isDestroyed() || !this.folder(here)) return
    const b = id ? findBookmark(this.tree.get(), (x) => x.id === id) : undefined
    let picked: FolderMenuPick | undefined
    const items = folderItemMenu(b, here).map((e): MenuItemConstructorOptions => (e === '-' ? { type: 'separator' } : { label: e.label.replace(/&/g, '&&'), click: () => (picked = e.pick) }))
    this.menuOpen = true
    Menu.buildFromTemplate(items).popup({
      window: win,
      // the click comes before the close; none picked and the popup left meanwhile — closed as a click elsewhere
      callback: () =>
        setTimeout(() => {
          this.menuOpen = false
          if (picked) this.close(picked)
          else if (!win.isDestroyed() && !win.isFocused()) this.close()
        }, 0),
    })
  }

  /** A bookmark dragged in the popup to a place: moved, the popup shown anew (it stays open). */
  move(id: string, place: BookmarkPlace): void {
    if (!this.showing || this.showing.native) return
    const list = this.tree.get()
    const next = moveBookmark(list, id, place)
    if (next === list) return
    this.tree.set(next)
    this.send(false)
  }

  /**
   * A bookmark dragged out of the popup (its point on the screen; none — back inside): told to the window as its own
   * point, where the bar marks the place and, let go, takes it. Let go over the window — the popup closes (as a
   * browser's menu does once a bookmark leaves it).
   */
  dragOut(id: string, at: { x: number; y: number } | undefined, drop: boolean): void {
    const main = this.main()
    if (!this.showing || this.showing.native || !main || main.isDestroyed() || !findBookmark(this.tree.get(), (b) => b.id === id)) return
    const point = at && screenToPage(at, main.getContentBounds(), main.webContents.getZoomFactor())
    this.emit('folderDrag', { id, at: point, drop })
    if (drop && point) this.close()
  }

  private folder(id: string): Bookmark | undefined {
    const f = findBookmark(this.tree.get(), (b) => b.id === id)
    return f?.children ? f : undefined
  }

  private send(fresh: boolean): void {
    const s = this.showing
    const folder = s && this.folder(s.id)
    if (!s || !this.win || this.win.isDestroyed()) return
    if (!folder) return this.close()
    if (!fresh) s.seq = ++this.seq
    emit(this.win.webContents, 'onFolderPopup', { folder, seq: s.seq, fresh })
  }

  /** The folder as a native menu under its chip (the popup's page not there or not answering). */
  private showNative(s: Showing): void {
    const parent = this.main()
    const folder = this.folder(s.id)
    if (!parent || parent.isDestroyed() || !folder) return this.close()
    s.native = true
    clearTimeout(s.timer)
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) this.win.hide()
    let picked: FolderMenuPick | undefined
    Menu.buildFromTemplate(nativeItems(nativeFolderMenu(folder), (p) => (picked = p))).popup({
      window: parent,
      x: Math.round(s.at.x),
      y: Math.round(s.at.bottom),
      // the click comes before the close
      callback: () => setTimeout(() => this.showing === s && this.close(picked), 0),
    })
  }

  /** The popup's page gone (its process stopped, its page not loaded): the window dropped, made anew next time. */
  private dropWindow(win: BrowserWindow, why: string): void {
    if (this.win !== win) return
    console.warn(`[folderpop] page lost: ${why}`)
    this.win = undefined
    this.loaded = Promise.resolve()
    const s = this.showing
    if (s && !s.native) this.showNative(s)
    if (!win.isDestroyed()) win.destroy()
  }

  private ensure(): BrowserWindow | undefined {
    if (this.win && !this.win.isDestroyed()) return this.win
    const parent = this.main()
    if (!parent || parent.isDestroyed()) return undefined
    const win = createFolderPopupWindow(this.mainDir, parent, this.ground)
    this.loaded = new Promise((res) => win.webContents.once('did-finish-load', () => res()))
    // a click anywhere else (the main window, another app): closed
    win.on('blur', () => !this.menuOpen && this.showing && !this.showing.native && this.close())
    win.webContents.on('render-process-gone', (_e, d) => this.dropWindow(win, `${d.reason} (${d.exitCode})`))
    win.webContents.on('did-fail-load', (_e, code, desc, _url, isMainFrame) => isMainFrame && this.dropWindow(win, `${desc} (${code})`))
    win.on('closed', () => {
      if (this.win !== win) return
      this.win = undefined
      this.close()
    })
    this.win = win
    return win
  }
}
