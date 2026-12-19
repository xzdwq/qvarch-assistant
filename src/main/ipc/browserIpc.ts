import { app as electronApp } from 'electron'
import { join } from 'node:path'
import { BROWSER_METHODS, type BrowserEventArgs } from '../../shared/browser'
import { EXTENSION_METHODS } from '../../shared/extensions/api'
import { SQL_METHODS } from '../../shared/sql'
import { TEST_FILES_METHODS } from '../../shared/testFiles'
import type { AppContext } from '../app/appContext'
import { Browser } from '../browser'
import { openExternalFrom } from '../browser/externalApps'
import { linkPreviews } from '../browser/linkPreview'
import { guestOf, netClear, netListen, netThrottle, setupNoteBrowser } from '../noteBrowser'
import { registerBrowserPageIpc } from './browserPageIpc'
import { registerFolderPopupIpc } from './folderPopupIpc'
import { emit, handle, handleDispatch, listen } from './router'

/**
 * The Браузер section (its pages, recording, checks, the API map), the notebook's test files, «Базы данных» — each a
 * service the window calls by method name — and the notes' browser component (a page's requests listened to).
 */
export function registerBrowserIpc(app: AppContext): void {
  // the pages' preload: the section's tabs and the notes' browsers (a scenario's recorder) — one file
  const preload = join(app.mainDir, '../preload/browser.js')
  const browser = new Browser(app.store.root, { preload, hookWorker: app.script('hookWorker.js'), extWorker: app.script('extWorker.js'), inspectWorker: app.script('inspectWorker.js') }, (type, payload) => app.emitToMain('onBrowser', ...([type, payload] as BrowserEventArgs)))
  app.browser = browser
  registerBrowserPageIpc(browser)
  registerFolderPopupIpc(app, browser)
  if (app.windows.main && !app.windows.main.isDestroyed()) browser.attach(app.windows.main)
  electronApp.on('will-quit', () => browser.extensions.stop())
  // a file picked while recording: into the notebook's «Записанные»
  browser.onRecordFiles = (paths) => app.files().recorded(paths)

  handleDispatch('browser', BROWSER_METHODS, () => browser)
  handleDispatch('extensions', EXTENSION_METHODS, () => browser.extensions)
  // the notes' link cards: pages read through the browser's profile
  handle('linkPreview', async (_e, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new Error('не адрес страницы')
    return linkPreviews.get(url)
  })
  handleDispatch('files', TEST_FILES_METHODS, () => app.files())
  // «Базы данных»: made on its first use (the notebook is there by then)
  handleDispatch('sql', SQL_METHODS, () => app.sql())
  listen('browserLayout', (_e, rects) => browser.layout(Array.isArray(rects) ? rects : []))
  listen('browserOpen', (_e, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return
    browser.open(url)
    app.windows.showMain({ view: 'browser' })
  })

  // the notes' browser component
  const nbEmit = (host: Electron.WebContents, type: string, payload: unknown) => emit(host, 'onNoteBrowser', type, payload)
  setupNoteBrowser(nbEmit, () => browser.uaOverride(), {
    // the section's pages' own (a scenario's recorder; its other parts answer the section's tabs only)
    preload,
    navigated: (wc, url) => browser.scenario.onNavigated(wc, url),
    domReady: (wc) => browser.scenario.onDomReady(wc),
    // (the same profile: the same sites let through as the section's)
    toApp: (from, url) => void openExternalFrom(browser, from, url),
  })
  handle('nbNet', (e, id, on, preserve) => netListen(e.sender, Number(id), !!on, !!preserve, nbEmit))
  handle('nbNetClear', (e, id) => netClear(e.sender, Number(id)))
  handle('nbThrottle', (e, id, network) => netThrottle(e.sender, Number(id), String(network ?? '')))
  // the saved logins of a note's browser tab's site (only its own window's tabs)
  handle('nbPwLogins', (e, id) => browser.passwordVault.loginsOf(guestOf(e.sender, Number(id))))
  handle('nbPwFill', (e, id, loginId) => browser.passwordVault.fillPage(guestOf(e.sender, Number(id)), String(loginId)))
  handle('nbPwRec', (e, id, note, key, name) => browser.scenario.startIn(e.sender, String(note), String(key), Number(id), String(name)))
}
