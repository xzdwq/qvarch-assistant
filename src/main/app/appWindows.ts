import { app, Menu, nativeTheme, shell, Tray, type BrowserWindow } from 'electron'
import type { AppCommand } from '../../shared/api'
import { TITLEBAR_HEIGHT, windowLook, type WindowLook } from '../../shared/theme'
import { makeIcon } from '../icon'
import { emit } from '../ipc/router'
import { createMainWindow, Island } from '../windows'
import type { AppContext } from './appContext'

/** Where the main window opens (a day, a block, a section). */
export type Nav = { day?: string; entryId?: string; view?: 'day' | 'settings' | 'browser' }

/**
 * The app's windows: the main window (hidden, not closed, until the app quits), the island, the tray; the app's own
 * commands (toggle the island, reload, quit…).
 */
export class AppWindows {
  main?: BrowserWindow
  island?: Island
  /** The app is quitting: the main window closes for real. */
  quitting = false
  private tray?: Tray
  constructor(private readonly app: AppContext) {}

  /** The main window shown (made when there is none), at a place of it when asked. */
  showMain(nav?: Nav): void {
    if (!this.main || this.main.isDestroyed()) {
      const win = this.makeMain()
      win.once('ready-to-show', () => {
        win.show()
        if (nav) emit(win.webContents, 'onNavigate', nav)
      })
      return
    }
    if (this.main.isMinimized()) this.main.restore()
    this.main.show()
    this.main.focus()
    if (nav) emit(this.main.webContents, 'onNavigate', nav)
  }
  /** The main window made (not shown yet): the browser lives in it, the tablet follows it, closing hides it. */
  makeMain(): BrowserWindow {
    const win = createMainWindow(this.app.mainDir, this.look())
    this.main = win
    this.applyTheme()
    this.app.browser?.attach(win)
    // "only the Qvarch window" follows this window
    this.app.tablet?.refresh()
    win.on('close', (e) => {
      if (this.quitting) return
      e.preventDefault()
      win.hide()
    })
    return win
  }
  /** What main draws the windows with now: the user's theme, «as Windows» — by the system. */
  private look(): WindowLook {
    return windowLook(this.app.store.cfg.ui.theme, nativeTheme.shouldUseDarkColors)
  }
  /** The windows' own colours (the canvas, the native min/max/close, what the browser draws itself) follow the theme. */
  applyTheme(): void {
    const look = this.look()
    this.app.browser?.setLook(look)
    this.app.browser?.folderPopup?.setGround(look.bg)
    if (!this.main || this.main.isDestroyed()) return
    this.main.setBackgroundColor(look.bg)
    this.main.setTitleBarOverlay({ color: look.bg, symbolColor: look.symbol, height: TITLEBAR_HEIGHT })
  }

  // ---------- the island ----------
  /** The island made (shown once ready — or not: the app starting keeps it closed until it is asked for). */
  createIsland(show = true): void {
    this.island = new Island(this.app.mainDir, this.app.store.cfg.island, (pos) => this.app.store.update({ island: pos }), show)
  }
  toggleIsland(): void {
    if (!this.island || this.island.win.isDestroyed()) this.createIsland()
    else if (this.island.win.isVisible()) this.island.win.hide()
    else this.island.win.showInactive()
  }
  resetIsland(): void {
    if (!this.island || this.island.win.isDestroyed()) this.createIsland()
    this.island?.reset()
    this.island?.win.showInactive()
  }
  /** The global hotkey: the island shown, focused, its label field asked to take the input. */
  focusIsland(): void {
    if (!this.island || this.island.win.isDestroyed()) this.createIsland()
    this.island?.focus()
    emit(this.island?.win.webContents, 'onIslandHotkey')
  }

  /** An app command (the tray, the windows' menus). */
  runCommand(cmd: AppCommand): void {
    switch (cmd) {
      case 'island-toggle':
        return this.toggleIsland()
      case 'island-reset':
        return this.resetIsland()
      case 'devtools':
        return this.main?.webContents.toggleDevTools()
      // the window's page loaded anew (its own scripts, styles — what was changed by hand goes)
      case 'reload':
        return this.main?.webContents.reloadIgnoringCache()
      case 'open-data-folder':
        return void shell.openPath(this.app.store.root)
      case 'quit':
        this.quitting = true
        return app.quit()
    }
  }
  createTray(): void {
    this.tray = new Tray(makeIcon(32))
    this.tray.setToolTip('Qvarch Assistant')
    const menu = Menu.buildFromTemplate([
      { label: 'Открыть', click: () => this.showMain() },
      { label: 'Показать / скрыть island', click: () => this.toggleIsland() },
      { label: 'Вернуть island наверх по центру', click: () => this.resetIsland() },
      { type: 'separator' },
      { label: 'Выход', click: () => this.runCommand('quit') },
    ])
    this.tray.setContextMenu(menu)
    this.tray.on('click', () => this.showMain())
  }
  /**
   * Starting with Windows (the packaged app only), hidden in the tray. The portable app starts by its own exe: the copy
   * it runs from is unpacked into %TEMP% for this run only.
   */
  applyAutoStart(): void {
    if (!app.isPackaged) return
    const portable = process.env.PORTABLE_EXECUTABLE_FILE
    app.setLoginItemSettings({ openAtLogin: this.app.store.cfg.autoStart, args: ['--hidden'], ...(portable ? { path: portable } : {}) })
  }
}
