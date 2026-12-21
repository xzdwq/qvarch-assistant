import { BrowserWindow, screen, type Rectangle } from 'electron'
import type { IslandLayout } from '../../shared/api'
import { ISLAND_PILL, ISLAND_WINDOW, nextDock, type Dock } from '../../shared/island'
import { defaultPill, islandLayoutFor, islandWindowPos, layoutChanged, nearContent, pillAfterDrag, rectsIntersect, type Point } from '../../shared/tracker/islandPlacement'
import { emit } from '../ipc/router'
import { forwardConsole, loadPage, pagePreferences } from '../windowPage'

/** The island's window is see-through: only its content is drawn. */
const TRANSPARENT = '#00000000'
/** How near the island's content (px) its click-through window still passes mouse moves to its page. */
const NEAR_CONTENT = 48
/** How far (px) the cursor may go from a "solid" window before it is made click-through again. */
const FAR_FROM_WINDOW = 60

/** The work area of the display nearest to a point. */
const workAreaAt = (p: Point): Rectangle => screen.getDisplayNearestPoint({ x: Math.round(p.x), y: Math.round(p.y) }).workArea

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
  private pill: Point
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
      webPreferences: pagePreferences(mainDir),
    })
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setVisibleOnAllWorkspaces(true)
    this.win.setIgnoreMouseEvents(true)
    loadPage(this.win, 'island', mainDir)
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

  private validPill(saved: { x?: number; y?: number }): Point {
    if (saved.x !== undefined && saved.y !== undefined) {
      const r = { x: saved.x, y: saved.y, ...ISLAND_PILL }
      if (screen.getAllDisplays().some((d) => rectsIntersect(r, d.workArea))) return { x: saved.x, y: saved.y }
    }
    return defaultPill(screen.getPrimaryDisplay().workArea)
  }

  private layoutFor(pill: Point): IslandLayout {
    return islandLayoutFor(this.dock, pill, workAreaAt(pill))
  }

  private windowPos(): Point {
    return islandWindowPos(this.dock, this.pill, workAreaAt(this.pill), this.layout.up)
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
    const wasDocked = !!this.dock
    this.dock = dock
    this.pill = pillAfterDrag({ dock, wasDocked, wa: display.workArea, c: { x: cx, y: cy }, win: { x, y }, up: this.layout.up })
    const layout = this.layoutFor(this.pill)
    const changed = layoutChanged(layout, this.layout)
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

  /**
   * Forwarding switched by the cursor's distance from the content (its rectangle on screen, widened — coarse: DIP may
   * drift across monitors' scaling); a safety net: if the window is still "solid" while the cursor is far outside it,
   * click-through again with a leave (a native drag keeps it under the cursor).
   */
  private tick(): void {
    if (this.win.isDestroyed() || !this.win.isVisible()) return
    const p = screen.getCursorScreenPoint()
    const b = this.win.getBounds()
    if (this.ignoring) {
      const near = nearContent(p, b, this.rect, NEAR_CONTENT)
      if (near === this.forwarding) return
      this.forwarding = near
      this.applyMouse()
      // (moved away faster than a forwarded move could tell the page)
      if (!near) emit(this.win.webContents, 'onIslandHover', { leave: true })
      return
    }
    if (!nearContent(p, b, { x: 0, y: 0, width: b.width, height: b.height }, FAR_FROM_WINDOW)) {
      this.setSolid(false)
      emit(this.win.webContents, 'onIslandHover', { leave: true })
    }
  }
}
