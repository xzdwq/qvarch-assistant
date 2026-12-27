import { BrowserWindow } from 'electron'
import { readCallback } from '../../shared/httpOauth'

/**
 * The sign-in page in a window of the browser's profile (`partition`): a session already open there passes by itself —
 * the window is shown only when the page stays to ask something. The way back is caught before it loads: the address
 * need not exist. Closed by the person, the run stopped — rejects.
 */
export function signInByWindow(partition: string, page: string, redirect: string, state: string, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) return Promise.reject(new Error('Прервано'))
  const win = new BrowserWindow({ show: false, width: 520, height: 720, title: 'Вход', autoHideMenuBar: true, webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false } })
  const wc = win.webContents
  return new Promise<string>((resolve, reject) => {
    let done = false
    const finish = (settle: () => void) => {
      if (done) return
      done = true
      signal?.removeEventListener('abort', onStop)
      settle()
      // (not from inside the page's own event)
      setImmediate(() => !win.isDestroyed() && win.destroy())
    }
    const onStop = () => finish(() => reject(new Error('Прервано')))
    signal?.addEventListener('abort', onStop)
    const look = (e: Electron.Event, url: string) => {
      const back = readCallback(url, redirect, state)
      if (!back) return
      e.preventDefault()
      finish(() => ('code' in back ? resolve(back.code) : reject(new Error(back.error))))
    }
    wc.on('will-redirect', (e) => look(e, e.url))
    wc.on('will-navigate', (e) => look(e, e.url))
    wc.on('did-finish-load', () => !done && win.show())
    wc.on('did-fail-load', (_e, code, desc, _url, isMain) => {
      // (-3: cut off by the next navigation — the way back itself)
      if (isMain && code !== -3) finish(() => reject(new Error(`Страница входа не открылась: ${desc || code}`)))
    })
    win.on('closed', () => finish(() => reject(new Error('Вход отменён'))))
    // (its failure comes as did-fail-load)
    wc.loadURL(page).catch(() => undefined)
  })
}
