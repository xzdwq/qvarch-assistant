import type { AppContext } from '../app/appContext'
import type { Browser } from '../browser'
import { FolderPopup } from '../browser/folderPopup'
import { FOLDER_MENU_ACTIONS, type FolderMenuPick } from '../../shared/browser/bookmarkMenu'
import type { BookmarkPlace } from '../../shared/browser/bookmarkTree'
import { listen } from './router'

/** A pick as the popup's page sent it, checked (an action known, an id). */
const asPick = (p: unknown): FolderMenuPick | undefined => {
  const x = p as Partial<FolderMenuPick> | undefined
  return x && typeof x.id === 'string' && FOLDER_MENU_ACTIONS.includes(x.action as FolderMenuPick['action']) ? { action: x.action!, id: x.id, newTab: !!x.newTab, keep: !!x.keep } : undefined
}
/** A place as the popup's page sent it, checked. */
const asPlace = (p: unknown): BookmarkPlace | undefined => {
  const x = p as { into?: unknown; folder?: unknown; at?: unknown } | undefined
  if (typeof x?.into === 'string') return { into: x.into }
  return typeof x?.at === 'number' && Number.isInteger(x.at) && x.at >= 0 ? { folder: typeof x.folder === 'string' ? x.folder : undefined, at: x.at } : undefined
}

/** A screen point as the popup's page sent it, checked (none — not a point). */
const asPoint = (p: unknown): { x: number; y: number } | undefined => {
  const x = p as { x?: unknown; y?: unknown } | undefined
  return typeof x?.x === 'number' && typeof x.y === 'number' && Number.isFinite(x.x) && Number.isFinite(x.y) ? { x: x.x, y: x.y } : undefined
}

/** The bookmark folders' popup window: made for the browser; its page's messages taken from it only. */
export function registerFolderPopupIpc(app: AppContext, browser: Browser): void {
  const popup = new FolderPopup(app.mainDir, () => app.windows.main, { get: () => browser.bookmarks(), set: (list) => browser.setBookmarks(list) }, browser.emit)
  browser.folderPopup = popup
  listen('folderPopupSize', (e, seq, w, h) => popup.isPage(e.sender) && popup.sized(Number(seq), Number(w) || 0, Number(h) || 0))
  listen('folderPopupPick', (e, pick) => {
    if (!popup.isPage(e.sender)) return
    const p = asPick(pick)
    if (p?.keep) popup.pickKept(p)
    else popup.close(p)
  })
  listen('folderPopupItemMenu', (e, id, here) => popup.isPage(e.sender) && popup.itemMenu(String(id ?? ''), String(here ?? '')))
  listen('folderPopupMove', (e, id, place) => {
    const to = asPlace(place)
    if (popup.isPage(e.sender) && to) popup.move(String(id), to)
  })
  listen('folderPopupDragOut', (e, id, at, drop) => popup.isPage(e.sender) && popup.dragOut(String(id), asPoint(at), !!drop))
}
