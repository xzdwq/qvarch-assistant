import { computed, reactive, ref, watch } from 'vue'
import { browserId, toUrl, type Bookmark, type BrowserTab } from '@shared/browser'
import type { FolderMenuAction, FolderMenuPick } from '@shared/browser/bookmarkMenu'
import { bookmarkPath, changeBookmark, findBookmark, flatBookmarks, folderOrBar, parentOfBookmark, sameSite, withoutBookmarks, withTabIcons } from '@shared/browser/bookmarkTree'
import { bookmarks, hostOf, tabs } from '../../lib/browser'
import { lastFolder } from './bookmarkPlace'

/**
 * A press on a folder's chip this soon after its popup closed is the press that closed it (the popup is a window of
 * its own: a press on the main window takes its focus away, and it closes): it stays closed — the chip toggles it.
 */
const FOLDER_RECLICK_MS = 250

/** A bookmark or a folder being made / changed (the dialog's fields). */
export type BookmarkEdit = { id: string; title: string; url: string; folder: string; isFolder: boolean; page?: Pick<Bookmark, 'url' | 'icon'> }

/**
 * The bookmarks: the bar, the star in the address line, a folder's contents (its popup window under its chip — over
 * the pages: main/browser/folderPopup), their menu, the dialog that makes / changes one; the start page's tiles (bookmarks and the most visited).
 */
export function useBookmarks(deps: { active: () => boolean; byId: (id?: string) => BrowserTab | undefined; isBlank: (url?: string) => boolean; openUrl: (url: string, inNew?: boolean) => void }) {
  const { byId, isBlank } = deps
  const findBm = (pred: (b: Bookmark) => boolean) => findBookmark(bookmarks.value, pred)
  const parentOf = (id: string) => parentOfBookmark(bookmarks.value, id)
  const starred = (id?: string) => {
    const u = byId(id)?.url
    return !!u && !isBlank(u) && !!findBm((b) => b.url === u)
  }
  const saveBms = (list: Bookmark[]) => void window.qa.browser('setBookmarks', JSON.parse(JSON.stringify(list)) as Bookmark[])
  /** Icons that would not load (a globe instead; a bookmark's next icon is tried anew). */
  const badIcon = reactive(new Set<string>())
  const hasFolders = computed(() => !!findBm((b) => !!b.children))
  const bmEdit = ref<BookmarkEdit>()
  /** The star: off — removed; on — with folders, asked where to (the last one's folder offered) and its name; else straight to the bar. */
  function toggleStar(id?: string): void {
    const t = byId(id)
    if (!t || isBlank(t.url)) return
    if (findBm((b) => b.url === t.url)) return saveBms(withoutBookmarks(bookmarks.value, (b) => b.url === t.url))
    const title = t.title || hostOf(t.url)
    if (hasFolders.value) bmEdit.value = { id: '', title, url: t.url, folder: folderOrBar(bookmarks.value, lastFolder.value), isFolder: false, page: { url: t.url, icon: t.favicon || undefined } }
    else saveBms([...bookmarks.value, { id: browserId(), title, url: t.url, ...(t.favicon ? { icon: t.favicon } : {}) }])
  }
  // a bookmark without its icon gets it when its page shows one
  watch(tabs, (list) => {
    const next = withTabIcons(bookmarks.value, list)
    if (next) saveBms(next)
  })
  function saveBmEdit(): void {
    const e = bmEdit.value
    if (!e) return
    bmEdit.value = undefined
    const old = e.id ? findBm((b) => b.id === e.id) : undefined
    // (the icon goes with its site: another address — another icon, taken when its page opens)
    const page = old ?? e.page
    const url = toUrl(e.url)
    const icon = page?.icon && sameSite(page.url, url) ? page.icon : undefined
    const item: Bookmark = e.isFolder
      ? { id: e.id || browserId(), title: e.title.trim() || 'Папка', children: old?.children ?? [] }
      : { id: e.id || browserId(), title: e.title.trim() || hostOf(e.url), url, ...(icon ? { icon } : {}) }
    // (a folder never into itself, nor into a folder inside it — it would go with it: kept where it was)
    const into = e.folder && (e.folder === item.id || bookmarkPath(bookmarks.value, e.folder).includes(item.id)) ? (parentOf(item.id)?.id ?? '') : e.folder
    if (!e.id && !e.isFolder) lastFolder.value = into
    saveBms(changeBookmark(bookmarks.value, item, into || undefined))
  }

  // ---------- a folder's contents: its popup window under its chip (over the pages, as a browser's) ----------
  /** A bookmark being dragged (its id). */
  const bmDrag = ref<string>()
  /** The folder whose menu is open (its chip shown pressed). */
  const folderOpen = ref<string>()
  /** The last folder menu closed, and when: the press on its own chip that closed it only closes it. */
  let folderShut = { id: '', at: 0 }
  async function openFolder(b: Bookmark, chip: HTMLElement, pressedAt: number): Promise<void> {
    if (folderShut.id === b.id && pressedAt - folderShut.at < FOLDER_RECLICK_MS) return
    const r = chip.getBoundingClientRect()
    folderOpen.value = b.id
    const pick = await window.qa.browser('folderMenu', b.id, { x: r.left, top: r.top - 2, bottom: r.bottom + 2 })
    folderOpen.value = undefined
    folderShut = { id: b.id, at: performance.now() }
    if (pick) runFolderPick(pick)
  }
  /** A folder menu's pick done (also one made with the popup left open — the wheel's click). */
  const runFolderPick = (pick: FolderMenuPick) => FOLDER_PICKS[pick.action](pick)
  /** A folder menu's picks: what each does (shared/browser/bookmarkMenu). */
  const FOLDER_PICKS: Record<FolderMenuAction, (p: FolderMenuPick) => void> = {
    open: (p) => {
      const url = findBm((b) => b.id === p.id)?.url
      if (url) deps.openUrl(url, !!p.newTab)
    },
    openAll: (p) => {
      for (const b of findBm((x) => x.id === p.id)?.children ?? []) if (b.url) deps.openUrl(b.url, true)
    },
    copy: (p) => BM_MENU_ACTIONS.copy(findBm((b) => b.id === p.id)),
    external: (p) => BM_MENU_ACTIONS.external(findBm((b) => b.id === p.id)),
    edit: (p) => BM_MENU_ACTIONS.edit(findBm((b) => b.id === p.id)),
    del: (p) => BM_MENU_ACTIONS.del(findBm((b) => b.id === p.id)),
    newFolder: (p) => newFolder(p.id),
  }

  /** A bookmark clicked (`e.timeStamp` — when it was pressed): a folder — its menu, a bookmark — its page. */
  function openBm(b: Bookmark, e: MouseEvent): void {
    const chip = e.currentTarget as HTMLElement | null
    if (b.children) {
      if (chip) void openFolder(b, chip, e.timeStamp)
    } else if (b.url) deps.openUrl(b.url, e.ctrlKey || e.metaKey || e.button === 1)
  }
  /** The dialog for a new folder: on the bar, or inside a folder (its id). */
  const newFolder = (into = '') => (bmEdit.value = { id: '', title: 'Новая папка', url: '', folder: into, isFolder: true })
  async function onBmMenu(b: Bookmark | undefined, e: MouseEvent): Promise<void> {
    const items = b
      ? [...(b.url ? [{ id: 'new', label: 'Открыть в новой вкладке' }, { id: 'external', label: 'Открыть в системном браузере' }, { id: 'copy', label: 'Копировать адрес' }, { id: '-', label: '' }] : []), { id: 'edit', label: b.children ? 'Переименовать…' : 'Изменить…' }, { id: 'del', label: b.children ? 'Удалить папку' : 'Удалить' }, { id: '-', label: '' }, { id: 'folder', label: 'Новая папка…' }]
      : [{ id: 'folder', label: 'Новая папка…' }]
    const pick = await window.qa.browser('choose', items, e.clientX, e.clientY)
    if (pick && Object.hasOwn(BM_MENU_ACTIONS, pick)) BM_MENU_ACTIONS[pick](b)
  }
  /** The bookmark menu's items: what each does (to the bookmark clicked; none — the bar's empty place). */
  const BM_MENU_ACTIONS: Record<string, (b: Bookmark | undefined) => void> = {
    new: (b) => {
      if (b?.url) deps.openUrl(b.url, true)
    },
    // (the page's own browser not let run — the address still reachable)
    external: (b) => {
      if (b?.url) window.qa.openExternal(b.url)
    },
    copy: (b) => {
      if (b?.url) void navigator.clipboard.writeText(b.url)
    },
    edit: (b) => {
      if (b) bmEdit.value = { id: b.id, title: b.title, url: b.url ?? '', folder: parentOf(b.id)?.id ?? '', isFolder: !!b.children }
    },
    del: (b) => {
      // (a folder with something in it — asked first)
      if (b && (!b.children?.length || confirm(`Удалить папку «${b.title}» со всем, что в ней?`))) saveBms(withoutBookmarks(bookmarks.value, (x) => x.id === b.id))
    },
    folder: () => newFolder(),
  }

  // ---------- the start page: bookmarks and the most visited ----------
  const popular = ref<Array<{ url: string; title: string }>>([])
  // (asked anew when the section is shown and when a blank tab comes or goes — not at every news of the tabs)
  watch(
    [deps.active, () => tabs.value.filter((t) => isBlank(t.url)).map((t) => t.id).join()],
    async () => (popular.value = (await window.qa.browser('suggest', '')).filter((x) => !x.bookmark).slice(0, 12)),
    { immediate: true },
  )
  const flatBms = computed(() => flatBookmarks(bookmarks.value, 24))
  return { findBm, parentOf, starred, saveBms, badIcon, hasFolders, bmEdit, toggleStar, saveBmEdit, folderOpen, bmDrag, openBm, runFolderPick, onBmMenu, popular, flatBms }
}
