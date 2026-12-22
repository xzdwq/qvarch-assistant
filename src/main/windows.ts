import { app, BrowserWindow, shell, WebContentsView } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { makeIcon } from './icon'
import { DEFAULT_THEME, themeBg, themeSymbol } from '../shared/theme'
import { attachEditMenu } from './editMenu'
import { forwardConsole, loadPage, pagePreferences } from './windowPage'

export { Island } from './island/islandWindow'

/**
 * The layer of the popovers over the browser's pages (shared/popLayer): a see-through view inside the main window,
 * above its pages — in the window's own coordinates, as the pages are (nothing to follow, nothing rounded apart).
 */
export function createPopLayerView(mainDir: string): WebContentsView {
  const view = new WebContentsView({ webPreferences: { ...pagePreferences(mainDir), backgroundThrottling: false } })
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
    webPreferences: { ...pagePreferences(mainDir), backgroundThrottling: false },
  })
  win.setMenu(null)
  loadPage(win, 'folderpop', mainDir)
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
const WINDOW_BG = themeBg(DEFAULT_THEME)
const TITLEBAR_SYMBOLS = themeSymbol(DEFAULT_THEME)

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
    webPreferences: { ...pagePreferences(mainDir), webviewTag: true },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  // the app never leaves its own page (a file dropped on it would open in its place)
  // (it is one page: a navigation is never its own — loading and reloading are not navigations)
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  loadPage(win, 'index', mainDir)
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
