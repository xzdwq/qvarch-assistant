import type { Bookmark } from './tabs'

/** What a pick in a bookmark folder's popup does (to the bookmark / folder of its `id`). */
export const FOLDER_MENU_ACTIONS = ['open', 'openAll', 'copy', 'external', 'edit', 'del', 'newFolder'] as const
export type FolderMenuAction = (typeof FOLDER_MENU_ACTIONS)[number]

/**
 * A pick in a folder's popup; `newTab` — in a new tab (the wheel's click, Ctrl / Shift held); `keep` — done with the
 * popup left open (the wheel's click: one more bookmark may be opened from it).
 */
export interface FolderMenuPick {
  action: FolderMenuAction
  id: string
  newTab?: boolean
  keep?: boolean
}

/** A folder chip's box on the screen (where its popup opens: under it, or over it when there is no room below). */
export interface FolderAnchor {
  x: number
  top: number
  bottom: number
}

/** What a folder's popup shows: the folder opened from the bar (deeper folders are opened inside the popup). */
export interface FolderPopupData {
  folder: Bookmark
  /** Which showing it is: the page's size told for an older one is not taken. */
  seq: number
  /** A new opening (from the folder itself, at the top); else the same one shown anew (a bookmark moved). */
  fresh: boolean
}

/** The popup's size: as wide as its titles within these, as tall as its rows up to `maxH` (then scrolled). */
export const FOLDER_POPUP = { minW: 220, maxW: 360, maxH: 520, edge: 8 } as const

type Rect = { x: number; y: number; width: number; height: number }

/**
 * Where a folder's popup goes on the screen: under its chip from the chip's left edge; no room for all of it below
 * and more above — over the chip; never past the work area (shorter then — it scrolls).
 */
export function folderPopupBounds(anchor: FolderAnchor, size: { w: number; h: number }, work: Rect): Rect {
  const { minW, maxW, maxH, edge } = FOLDER_POPUP
  const width = Math.round(Math.min(Math.max(size.w, minW), maxW, work.width - 2 * edge))
  const want = Math.round(Math.min(size.h, maxH))
  const below = work.y + work.height - edge - anchor.bottom
  const above = anchor.top - work.y - edge
  const up = want > below && above > below
  const height = Math.max(1, Math.min(want, up ? above : below))
  const x = Math.round(Math.min(Math.max(anchor.x, work.x + edge), work.x + work.width - edge - width))
  return { x, y: Math.round(up ? anchor.top - height : anchor.bottom), width, height }
}

/**
 * A screen point (a popup's row dragged out of it) as a point of the main window's page: its content box on the screen,
 * the page's zoom; none — the point is not over the window.
 */
export function screenToPage(p: { x: number; y: number }, content: Rect, zoom = 1): { x: number; y: number } | undefined {
  const x = p.x - content.x
  const y = p.y - content.y
  if (x < 0 || y < 0 || x >= content.width || y >= content.height) return undefined
  return { x: x / zoom, y: y / zoom }
}

/** A right-click menu's item: its label and the pick it makes; '-' — a line. */
export type FolderItemMenuEntry = { label: string; pick: FolderMenuPick } | '-'

/**
 * The right-click menu of an item in a folder's popup (none — its empty place) inside the folder `here`: a bookmark —
 * open in a new tab, change, delete; a folder — open all inside, rename, delete; and a new folder here.
 */
export function folderItemMenu(b: Bookmark | undefined, here: string): FolderItemMenuEntry[] {
  const newFolder: FolderItemMenuEntry = { label: 'Новая папка…', pick: { action: 'newFolder', id: here } }
  if (!b) return [newFolder]
  const links = (b.children ?? []).filter((x) => x.url).length
  const own: FolderItemMenuEntry[] = b.children
    ? [...(links ? [{ label: `Открыть все (${links})`, pick: { action: 'openAll', id: b.id } } as const, '-' as const] : []), { label: 'Переименовать…', pick: { action: 'edit', id: b.id } }, { label: 'Удалить папку', pick: { action: 'del', id: b.id } }]
    : [
        { label: 'Открыть в новой вкладке', pick: { action: 'open', id: b.id, newTab: true } },
        { label: 'Открыть в системном браузере', pick: { action: 'external', id: b.id } },
        { label: 'Копировать адрес', pick: { action: 'copy', id: b.id } },
        '-',
        { label: 'Изменить…', pick: { action: 'edit', id: b.id } },
        { label: 'Удалить', pick: { action: 'del', id: b.id } },
      ]
  return [...own, '-', newFolder]
}

/** A native menu's entry for a folder: a bookmark (its pick), a deeper folder (its entries), a line, a note. */
export type NativeFolderEntry = { label: string; pick: FolderMenuPick } | { label: string; sub: NativeFolderEntry[] } | { label: string; disabled: true } | '-'

/** A title as a native menu shows it: one line, not too long. */
const NATIVE_LABEL_MAX = 70
const nativeLabel = (b: Bookmark): string => {
  const t = (b.title || b.url || '').replace(/\s+/g, ' ').trim()
  return t.length > NATIVE_LABEL_MAX ? `${t.slice(0, NATIVE_LABEL_MAX - 1)}…` : t
}

/**
 * A folder's contents as a native menu (when its popup window cannot be shown — its page's process not let run):
 * deeper folders as submenus, an empty one says so, «Открыть все» when it holds bookmarks.
 */
export function nativeFolderMenu(folder: Bookmark): NativeFolderEntry[] {
  const list = folder.children ?? []
  const items: NativeFolderEntry[] = list.flatMap((b): NativeFolderEntry[] => {
    if (b.children) return [{ label: nativeLabel(b) || 'Папка', sub: nativeFolderMenu(b) }]
    return b.url ? [{ label: nativeLabel(b), pick: { action: 'open', id: b.id } }] : []
  })
  if (!items.length) return [{ label: 'Пусто', disabled: true }]
  const links = list.filter((b) => b.url).length
  return links > 1 ? [...items, '-', { label: `Открыть все (${links})`, pick: { action: 'openAll', id: folder.id } }] : items
}
