import { app, type BrowserWindow } from 'electron'
import { join } from 'node:path'

/** A window's page: the dev server's, else the built one next to the main process's folder (`mainDir` — ctx.mainDir). */
export function loadPage(win: BrowserWindow, page: 'index' | 'island' | 'folderpop', mainDir: string): void {
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${page}.html`)
  else void win.loadFile(join(mainDir, `../renderer/${page}.html`))
}

/** Renderer warnings/errors end up in the main-process log. */
export function forwardConsole(win: BrowserWindow, name: string): void {
  win.webContents.on('console-message', (e) => {
    if (e.level === 'warning' || e.level === 'error' || !app.isPackaged) console.warn(`[${name}] ${e.message}`)
  })
}

/** The app's pages' web preferences: its preload, isolated. */
export function pagePreferences(mainDir: string): Electron.WebPreferences {
  return { preload: join(mainDir, '../preload/index.js'), sandbox: false, contextIsolation: true, nodeIntegration: false }
}
