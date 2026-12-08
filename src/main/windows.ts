import { app, BrowserWindow, screen, shell, WebContentsView, type Rectangle } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { IslandLayout } from '../shared/api'
import { emit } from './ipc/router'
import { ISLAND_PILL, ISLAND_WINDOW, nextDock, type Dock } from '../shared/island'
import { makeIcon } from './icon'
import { attachEditMenu } from './editMenu'

/** A window's page: the dev server's, else the built one next to the main process's folder (`mainDir` — ctx.mainDir). */
function load(win: BrowserWindow, page: 'index' | 'island' | 'folderpop', mainDir: string): void {
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${page}.html`)
  else void win.loadFile(join(mainDir, `../renderer/${page}.html`))
}

/** Renderer warnings/errors end up in the main-process log. */
function forwardConsole(win: BrowserWindow, name: string): void {
  win.webContents.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error' || !app.isPackaged) console.warn(`[${name}] ${e.message}`)
  })
}

function common(mainDir: string): Electron.WebPreferences {
  return { preload: join(mainDir, '../preload/index.js'), sandbox: false, contextIsolation: true, nodeIntegration: false }
}

/**
 * The layer of the popovers over the browser's pages (shared/popLayer): a see-through view inside the main window,
 * above its pages — in the window's own coordinates, as the pages are (nothing to follow, nothing rounded apart).
 */
export function createPopLayerView(mainDir: string): WebContentsView {
  const view = new WebContentsView({ webPreferences: { ...common(mainDir), backgroundThrottling: false } })
  view.setBackgroundColor('#00000000')
  const wc = view.webContents
  if (process.env.ELECTRON_RENDERER_URL) void wc.loadURL(`${process.env.ELECTRON_RENDERER_URL}/pop.html`)
  else void wc.loadFile(join(mainDir, '../renderer/pop.html'))
  wc.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error' || !app.isPackaged) console.warn(`[pop] ${e.message}`)
  })
  return view
}

/**
 * A bookmark folder's popup (main/browser/folderPopup): a window of its own over the main one — over the browser's
 * pages too, as a browser's menus are. Made once and kept hidden (its page loaded: shown at once); painted while
 * hidden, so it is shown with its new rows, not the last ones.
 */
export function createFolderPopupWindow(mainDir: string, parent: BrowserWindow): BrowserWindow {
  const win = new BrowserWindow({
    parent,
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: true,
    roundedCorners: true,
    backgroundColor: WINDOW_BG,
    paintWhenInitiallyHidden: true,
    width: 300,
    height: 100,
    webPreferences: { ...common(mainDir), backgroundThrottling: false },
  })
  win.setMenu(null)
  load(win, 'folderpop', mainDir)
  forwardConsole(win, 'folderpop')
  return win
}

export const TITLEBAR_HEIGHT = 38
/** The app's Windows identity (taskbar grouping, the Start menu shortcut). */
export const APP_ID = 'com.qvarch.assistant'
/**
 * The main window's colours before its page paints (main has no CSS): the default theme's background
 * and the native buttons' symbols; the page then sets the user's theme.
 */
const WINDOW_BG = '#0d1117'
const TITLEBAR_SYMBOLS = '#adb7c6'
/** The island's window is see-through: only its content is drawn. */
const TRANSPARENT = '#00000000'

/** Frameless main window with a custom title bar (VS Code style); native min/max/close via titleBarOverlay. */
export function createMainWindow(mainDir: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    title: 'Qvarch Assistant',
    icon: makeIcon(64),
    backgroundColor: WINDOW_BG,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: WINDOW_BG, symbolColor: TITLEBAR_SYMBOLS, height: TITLEBAR_HEIGHT },
    // the notes' browser component is a <webview> (held to the browser's profile — see noteBrowser.ts)
    webPreferences: { ...common(mainDir), webviewTag: true },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  // the app never leaves its own page (a file dropped on it would open in its place)
  // (it is one page: a navigation is never its own — loading and reloading are not navigations)
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  load(win, 'index', mainDir)
  forwardConsole(win, 'main')
  attachEditMenu(win)
  // pinned to the taskbar: it must start the portable exe itself (the copy it unpacks into %TEMP% is not the app)
  const exe = process.env.PORTABLE_EXECUTABLE_FILE
  if (process.platform === 'win32' && exe) win.setAppDetails({ appId: APP_ID, appIconPath: exe, appIconIndex: 0, relaunchCommand: `"${exe}"`, relaunchDisplayName: 'Qvarch Assistant' })
  return win
}

/**
 * The app's Start menu shortcut (if there is one) points at the portable exe: one made while it ran from a
 * temporary copy pointed there — after that copy went, Windows showed a blank icon for the app (the taskbar too).
 */
export function fixShortcut(): void {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE
  if (process.platform !== 'win32' || !exe || !app.isPackaged) return
  const lnk = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Qvarch Assistant.lnk')
  if (!existsSync(lnk)) return
  try {
    const cur = shell.readShortcutLink(lnk)
    if (cur.target === exe && cur.appUserModelId === APP_ID) return
    shell.writeShortcutLink(lnk, 'replace', { target: exe, icon: exe, iconIndex: 0, appUserModelId: APP_ID, description: 'Qvarch Assistant' })
  } catch {
    // not ours to touch after all
  }
}

/**
 * The pill stuck to an edge, let go with its centre at (cx, cy): at the top / bottom it slides along the edge
 * (kept on the screen); at a side x is that edge and y the pill's centre.
 */
function stuckPill(dock: Dock, wa: Rectangle, cx: number, cy: number): { x: number; y: number } {
  const alongEdge = () => Math.round(Math.max(wa.x, Math.min(wa.x + wa.width - ISLAND_PILL.width, cx - ISLAND_PILL.width / 2)))
  switch (dock) {
    case 'top':
      return { x: alongEdge(), y: wa.y }
    case 'bottom':
      return { x: alongEdge(), y: wa.y + wa.height - ISLAND_PILL.height }
    case 'left':
      return { x: wa.x, y: Math.round(cy) }
    case 'right':
      return { x: wa.x + wa.width - 1, y: Math.round(cy) }
    default: {
      const never: never = dock
      return never
    }
  }
}

/** How near the island's content (px) its click-through window still passes mouse moves to its page. */
const NEAR_CONTENT = 48

function intersects(a: Rectangle, b: Rectangle): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

/**
 * The "dynamic island".
 * The window has a fixed size, is transparent and click-through everywhere except the visible content
 * (the renderer reports that rectangle; mouse moves reach the page only near it). Pill ↔ panel morphing is pure
 * CSS — no window resizing.
 * Position is persisted as the top-left of the collapsed pill; the window is placed around it, so the pill
 * stays put; the content grows downward unless there is not enough room below — then upward.
 * Moving is the native window drag (-webkit-app-region: drag on the handle / header).
 */
export class Island {
  /** Never shown (development pictures). */
  static hidden = false
  readonly win: BrowserWindow
  private pill: { x: number; y: number }
  private dock: Dock | undefined
  private layout: IslandLayout
  /** Where the content is in the window (reported by the renderer) — the pill's real rectangle. */
  private rect = { x: (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2, y: 0, width: ISLAND_PILL.width, height: ISLAND_PILL.height }
  private ignoring = true
  /** Mouse moves forwarded to the page while click-through (only near the content — see tick). */
  private forwarding = false
  private placing = false
  private timers: NodeJS.Timeout[] = []

  constructor(
    /** The main process's build folder (ctx.mainDir): the page and its preload are found from it. */
    mainDir: string,
    saved: { x?: number; y?: number; dock?: Dock },
    private persist: (pos: { x: number; y: number; dock?: Dock }) => void,
    /** Shown once it is ready (the app starting — not: the tray / the hotkey show it). */
    show = true,
  ) {
    this.pill = this.validPill(saved)
    this.dock = saved.x !== undefined && saved.dock ? saved.dock : undefined
    this.layout = this.layoutFor(this.pill)
    this.win = new BrowserWindow({
      ...ISLAND_WINDOW,
      ...this.windowPos(),
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      show: false,
      backgroundColor: TRANSPARENT,
      webPreferences: common(mainDir),
    })
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setVisibleOnAllWorkspaces(true)
    this.win.setIgnoreMouseEvents(true)
    load(this.win, 'island', mainDir)
    forwardConsole(this.win, 'island')
    this.win.once('ready-to-show', () => show && !Island.hidden && this.win.showInactive())
    // the native drag ends with "moved" (Windows sends it once, on release)
    this.win.on('moved', () => this.onMoved())
    this.timers.push(setInterval(() => this.tick(), 40))
    // Windows may drop always-on-top after display changes / full-screen apps; re-assert periodically.
    this.timers.push(setInterval(() => !this.win.isDestroyed() && this.win.setAlwaysOnTop(true, 'screen-saver'), 60_000))
    const onDisplays = () => this.place()
    screen.on('display-metrics-changed', onDisplays)
    this.win.on('closed', () => {
      this.timers.forEach(clearInterval)
      screen.off('display-metrics-changed', onDisplays)
    })
  }

  get islandLayout(): IslandLayout {
    return this.layout
  }

  private validPill(saved: { x?: number; y?: number }): { x: number; y: number } {
    if (saved.x !== undefined && saved.y !== undefined) {
      const r = { x: saved.x, y: saved.y, ...ISLAND_PILL }
      if (screen.getAllDisplays().some((d) => intersects(r, d.workArea))) return { x: saved.x, y: saved.y }
    }
    const wa = screen.getPrimaryDisplay().workArea
    return { x: Math.round(wa.x + (wa.width - ISLAND_PILL.width) / 2), y: wa.y + 6 }
  }

  private workArea(): Rectangle {
    return screen.getDisplayNearestPoint({ x: Math.round(this.pill.x), y: Math.round(this.pill.y) }).workArea
  }

  private layoutFor(pill: { x: number; y: number }): IslandLayout {
    const wa = screen.getDisplayNearestPoint({ x: Math.round(pill.x), y: Math.round(pill.y) }).workArea
    switch (this.dock) {
      case 'top':
        return { up: false, dock: 'top' }
      case 'bottom':
        return { up: true, dock: 'bottom' }
      case 'left':
      case 'right':
        return { up: false, dock: this.dock, offset: Math.round(pill.y - this.sideTop(wa)) }
      case undefined:
        // downward by default; upward only when the expanded island would not fit below the pill
        return { up: pill.y + ISLAND_WINDOW.height > wa.y + wa.height }
      default: {
        const never: never = this.dock
        return never
      }
    }
  }

  /** At a side edge the window stands around the pill's centre (pill.y), inside the work area. */
  private sideTop(wa: Rectangle): number {
    return Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - ISLAND_WINDOW.height, this.pill.y - ISLAND_WINDOW.height / 2)))
  }

  private windowPos(): { x: number; y: number } {
    const wa = this.workArea()
    const cx = Math.round(this.pill.x - (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2)
    switch (this.dock) {
      case 'top':
        return { x: cx, y: wa.y }
      case 'bottom':
        return { x: cx, y: wa.y + wa.height - ISLAND_WINDOW.height }
      case 'left':
        return { x: wa.x, y: this.sideTop(wa) }
      case 'right':
        return { x: wa.x + wa.width - ISLAND_WINDOW.width, y: this.sideTop(wa) }
      default:
        return { x: cx, y: this.layout.up ? this.pill.y + ISLAND_PILL.height - ISLAND_WINDOW.height : this.pill.y }
    }
  }

  setRect(r: { x: number; y: number; width: number; height: number }): void {
    if ([r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0) this.rect = r
  }

  private place(): void {
    if (this.win.isDestroyed()) return
    this.placing = true
    this.win.setBounds({ ...this.windowPos(), ...ISLAND_WINDOW })
    setTimeout(() => (this.placing = false), 50)
  }

  /** The pill's rectangle on screen and its display, for a window at (x, y). */
  private pillAt(x: number, y: number) {
    const pill = { x: x + this.rect.x, y: y + this.rect.y, width: this.rect.width, height: this.rect.height }
    const cx = pill.x + pill.width / 2
    const cy = pill.y + pill.height / 2
    const display = screen.getDisplayNearestPoint({ x: Math.round(cx), y: Math.round(cy) })
    return { pill, cx, cy, display, dock: nextDock(pill, display, screen.getAllDisplays().filter((d) => d.id !== display.id), this.dock) }
  }

  /**
   * After a drag: released near an outer screen edge — the island sticks to it; anywhere else it floats there
   * (a stuck island is unstuck just by dragging it away). Edges between two monitors never catch it.
   */
  private onMoved(): void {
    if (this.placing || this.win.isDestroyed()) return
    const [x, y] = this.win.getPosition()
    const { cx, cy, display, dock } = this.pillAt(x, y)
    const wa = display.workArea
    const wasDocked = !!this.dock
    this.dock = dock
    if (dock) this.pill = stuckPill(dock, wa, cx, cy)
    else if (wasDocked)
      // unstuck: the full pill takes the place where the slim one was let go
      this.pill = { x: Math.round(cx - ISLAND_PILL.width / 2), y: Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - ISLAND_PILL.height, cy - ISLAND_PILL.height / 2))) }
    else
      this.pill = {
        x: Math.round(x + (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2),
        y: this.layout.up ? y + ISLAND_WINDOW.height - ISLAND_PILL.height : y,
      }
    const layout = this.layoutFor(this.pill)
    const changed = layout.up !== this.layout.up || layout.dock !== this.layout.dock || layout.offset !== this.layout.offset
    this.layout = layout
    if (changed) emit(this.win.webContents, 'onIslandLayout', layout)
    if (changed || dock || wasDocked) this.place()
    this.persist({ ...this.pill, dock: this.dock })
    emit(this.win.webContents, 'onIslandHover', { moved: true })
  }

  reset(): void {
    this.dock = undefined
    this.pill = this.validPill({})
    this.layout = this.layoutFor(this.pill)
    emit(this.win.webContents, 'onIslandLayout', this.layout)
    this.place()
    this.persist({ ...this.pill, dock: undefined })
  }

  focus(): void {
    // show() on a visible window replays the OS show animation of the whole island — only focus it
    if (!this.win.isVisible()) this.win.showInactive()
    this.win.focus()
  }

  blur(): void {
    if (this.win.isFocused()) this.win.blur()
  }

  /** Click-through is switched by the renderer (it knows exactly where its content is). */
  setSolid(solid: boolean): void {
    if (solid === !this.ignoring || this.win.isDestroyed()) return
    this.ignoring = !solid
    this.applyMouse()
  }

  /**
   * Click-through forwards mouse moves to the page only near the content. Electron forwards every move inside the
   * whole window (800×640, mostly transparent, over the other apps) and the page then sets its own cursor there:
   * the cursor of the window under it flickered with every pixel. Near the content the page still decides itself.
   */
  private applyMouse(): void {
    if (this.ignoring) this.win.setIgnoreMouseEvents(true, this.forwarding ? { forward: true } : undefined)
    else this.win.setIgnoreMouseEvents(false)
  }

  /** The cursor near the content: its rectangle on screen, widened (coarse — DIP may drift across monitors' scaling). */
  private nearContent(p: { x: number; y: number }, b: Rectangle): boolean {
    const r = this.rect
    return p.x >= b.x + r.x - NEAR_CONTENT && p.x <= b.x + r.x + r.width + NEAR_CONTENT && p.y >= b.y + r.y - NEAR_CONTENT && p.y <= b.y + r.y + r.height + NEAR_CONTENT
  }

  /**
   * Forwarding switched by the cursor's distance from the content; a safety net: if the window is still "solid"
   * while the cursor is far outside it, click-through again with a leave (a native drag keeps it under the cursor).
   */
  private tick(): void {
    if (this.win.isDestroyed() || !this.win.isVisible()) return
    const p = screen.getCursorScreenPoint()
    const b = this.win.getBounds()
    if (this.ignoring) {
      const near = this.nearContent(p, b)
      if (near === this.forwarding) return
      this.forwarding = near
      this.applyMouse()
      // (moved away faster than a forwarded move could tell the page)
      if (!near) emit(this.win.webContents, 'onIslandHover', { leave: true })
      return
    }
    const far = 60
    if (p.x < b.x - far || p.x > b.x + b.width + far || p.y < b.y - far || p.y > b.y + b.height + far) {
      this.setSolid(false)
      emit(this.win.webContents, 'onIslandHover', { leave: true })
    }
  }
}
