import type { WebContents } from 'electron'
import { matchesHotkey, searchHotkeyOr } from '../../shared/voice/hotkey'
import { contentsOf, type AppContext } from '../app/appContext'
import { pressOf, type WindowKeys } from '../app/windowKeys'
import { handle, listen } from './router'

/** The header's search line: its questions, its key from any page of the window and the way back to that page. */
export function registerSearchIpc(app: AppContext, keys: WindowKeys): void {
  handle('appFind', (_e, ask) => app.graph.find(ask))
  handle('appKnown', (_e, ids) => app.graph.known(ids))

  /** The page the key was pressed in, till the line is closed (none — the window's own: it finds its field itself). */
  let from: WebContents | undefined
  keys.add((page, key) => {
    if (!matchesHotkey(searchHotkeyOr(app.store.cfg.ui.search.hotkey), pressOf(key))) return undefined
    return () => {
      const main = contentsOf(app.windows.main)
      if (!main) return
      // (pressed again in the open line — the page it was opened from stays the one to go back to)
      if (page !== main) {
        from = page
        main.focus()
      }
      app.emitToMain('onSearchKey')
    }
  })
  listen('searchLeft', (_e, back) => {
    if (back && from && !from.isDestroyed()) from.focus()
    from = undefined
  })
  listen('hotkeyCapture', (_e, on) => void (keys.capturing = on))
}
