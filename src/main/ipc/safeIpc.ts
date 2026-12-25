import { app as electronApp, dialog, powerMonitor, safeStorage, shell, type OpenDialogOptions, type SaveDialogOptions } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import type { AppContext } from '../app/appContext'
import { Safe } from '../safe/safe'
import type { KeyWrap } from '../safe/safeKeys'
import { fetchMediaBytes } from '../vault/fetchMedia'
import { handle, listen } from './router'

/** The safe's key closed by Windows (DPAPI): this user on this computer only. */
const WINDOWS_WRAP: KeyWrap = {
  available: () => safeStorage.isEncryptionAvailable(),
  wrap: (text) => safeStorage.encryptString(text).toString('base64'),
  unwrap: (wrapped) => safeStorage.decryptString(Buffer.from(wrapped, 'base64')),
}
const KEY_FILTERS = [{ name: 'Файл-ключ сейфа', extensions: ['qsafekey'] }]

/** «Сейф»: the documents under a PIN. Only the window reaches it: no AI tool, no extension, no log knows of it. */
export function registerSafeIpc(app: AppContext): void {
  const safe = new Safe(app.store.root, WINDOWS_WRAP, (file) => shell.trashItem(file))
  const str = (v: unknown) => String(v ?? '')

  handle('safeList', () => safe.list())
  handle('safeCreate', (_e, title, pin) => safe.create(str(title), pin))
  handle('safeOpen', (_e, id, pin) => safe.open(str(id), str(pin)))
  handle('safeSave', (_e, id, text) => safe.save(str(id), str(text)))
  handle('safeLock', (_e, id) => safe.lock(id === undefined ? undefined : str(id)))
  handle('safeRename', (_e, id, title) => safe.rename(str(id), str(title)))
  handle('safeSetPin', (_e, id, pin) => safe.setPin(str(id), pin))
  handle('safeSetCommonPin', (_e, pin, current) => safe.setCommonPin(str(pin), current === undefined ? undefined : str(current)))
  handle('safeDelete', (_e, id) => safe.remove(str(id)))
  handle('safeSaveImage', (_e, id, bytes) => safe.saveImage(str(id), bytes))
  handle('safeFetchImage', async (_e, id, url) => safe.saveImage(str(id), await fetchMediaBytes(str(url))))
  handle('safeReadImage', (_e, rel) => safe.readImage(str(rel)))
  handle('safeLoadRuns', (_e, id) => safe.loadRuns(str(id)))
  handle('safeSaveRuns', (_e, id, json) => safe.saveRuns(str(id), str(json)))

  const main = () => app.windows.main
  // what is copied while a document is in front is not for the clipboard's history
  let shown = false
  const quiet = () => app.clipLog?.setQuiet(shown && !!main()?.isFocused())
  listen('safeInFront', (_e, on) => {
    shown = !!on
    quiet()
  })
  electronApp.on('browser-window-focus', quiet)
  electronApp.on('browser-window-blur', quiet)

  handle('safeExportKey', async () => {
    const opts: SaveDialogOptions = { title: 'Сохранить файл-ключ', defaultPath: 'Qvarch — ключ сейфа.qsafekey', filters: KEY_FILTERS }
    const w = main()
    const r = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts)
    if (r.canceled || !r.filePath) return undefined
    writeFileSync(r.filePath, safe.exportKey())
    return r.filePath
  })
  handle('safeImportKey', async () => {
    const opts: OpenDialogOptions = { title: 'Загрузить файл-ключ', properties: ['openFile'], filters: KEY_FILTERS }
    const w = main()
    const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    if (r.canceled || !r.filePaths[0]) return undefined
    return safe.importKey(readFileSync(r.filePaths[0], 'utf8'))
  })

  // Windows locked or going to sleep: the window saves what is typed and locks
  const lockAll = () => app.emitToMain('onSafeLock')
  powerMonitor.on('lock-screen', lockAll)
  powerMonitor.on('suspend', lockAll)
}
