import type { Bookmark, BrowserTab } from './tabs'

/** The bookmarks' tree: found, taken out, put in, its folders — each change a new tree (the old one untouched). */

/** The first bookmark (or folder) the test holds for, anywhere in the tree. */
export function findBookmark(list: Bookmark[], pred: (b: Bookmark) => boolean): Bookmark | undefined {
  for (const b of list) {
    if (pred(b)) return b
    const f = b.children && findBookmark(b.children, pred)
    if (f) return f
  }
  return undefined
}
/** The folder holding a bookmark (none — it is on the bar, or not there). */
export function parentOfBookmark(list: Bookmark[], id: string, parent?: Bookmark): Bookmark | undefined {
  for (const b of list) {
    if (b.id === id) return parent
    const f = b.children && parentOfBookmark(b.children, id, b)
    if (f) return f
  }
  return undefined
}
/** The tree without the bookmarks the test holds for (at any depth). */
export function withoutBookmarks(list: Bookmark[], pred: (b: Bookmark) => boolean): Bookmark[] {
  return list.filter((b) => !pred(b)).map((b) => (b.children ? { ...b, children: withoutBookmarks(b.children, pred) } : b))
}
/** A tree with `item` put into a folder (none — the bar) at a place (none — the end). */
export function insertBookmark(list: Bookmark[], folder: string | undefined, item: Bookmark, at?: number): Bookmark[] {
  const put = (l: Bookmark[]) => {
    const c = [...l]
    c.splice(at === undefined ? c.length : Math.min(at, c.length), 0, item)
    return c
  }
  if (!folder) return put(list)
  return list.map((b) => (b.id === folder ? { ...b, children: put(b.children ?? []) } : b.children ? { ...b, children: insertBookmark(b.children, folder, item, at) } : b))
}
/**
 * The tree with a bookmark changed (its title, its address, the folder `folder` it is to be in; none — the bar): left
 * in the same list — it keeps its place there, else it goes to the other list's end; one not there yet — added.
 */
export function changeBookmark(list: Bookmark[], item: Bookmark, folder?: string): Bookmark[] {
  const old = findBookmark(list, (b) => b.id === item.id)
  if (!old) return insertBookmark(list, folder, item)
  const from = parentOfBookmark(list, item.id)
  const at = from?.id === folder ? (from?.children ?? list).indexOf(old) : undefined
  return insertBookmark(withoutBookmarks(list, (b) => b.id === item.id), folder, item, at)
}
/** Where a bookmark is moved: into a folder (at its end), or a place in a list (a folder's; none — the bar). */
export type BookmarkPlace = { into: string } | { folder?: string; at: number }
/**
 * The tree with a bookmark moved to a place. In the list it was in, `at` counts it where it was (its own place left
 * it: the ones after it move up by one). A folder never goes into itself, nor deeper inside itself — then, and for
 * a bookmark not there, the tree as it was.
 */
export function moveBookmark(list: Bookmark[], id: string, to: BookmarkPlace): Bookmark[] {
  const b = findBookmark(list, (x) => x.id === id)
  const target = 'into' in to ? to.into : to.folder
  if (!b || (target && (target === id || bookmarkPath(list, target).includes(id)))) return list
  const rest = withoutBookmarks(list, (x) => x.id === id)
  if ('into' in to) return insertBookmark(rest, to.into, b)
  const from = parentOfBookmark(list, id)?.id
  const sibs = from ? (findBookmark(list, (x) => x.id === from)?.children ?? []) : list
  const was = sibs.findIndex((x) => x.id === id)
  const at = (to.folder ?? '') === (from ?? '') && was >= 0 && was < to.at ? to.at - 1 : to.at
  return insertBookmark(rest, to.folder || undefined, b, at)
}
/** A folder as a row of the «where» tree: its depth (0 — on the bar), whether folders are inside it, open or shut. */
export interface FolderRow {
  id: string
  title: string
  depth: number
  branches: boolean
  open: boolean
}
/**
 * The folders as the «where» tree's visible rows, in the tree's order: a shut folder hides what is inside it; `skip`
 * (a folder being moved) is left out with all inside it — a folder never goes into itself.
 */
export function folderTreeRows(list: Bookmark[], shut: ReadonlySet<string>, skip?: string): FolderRow[] {
  const out: FolderRow[] = []
  const isFolder = (b: Bookmark) => !!b.children && b.id !== skip
  const walk = (l: Bookmark[], depth: number) => {
    for (const b of l) {
      if (!isFolder(b)) continue
      const branches = b.children!.some(isFolder)
      const open = branches && !shut.has(b.id)
      out.push({ id: b.id, title: b.title, depth, branches, open })
      if (open) walk(b.children!, depth + 1)
    }
  }
  walk(list, 0)
  return out
}
/** The folders a bookmark is inside, the outermost first (none — it is on the bar). */
export function bookmarkPath(list: Bookmark[], id: string): string[] {
  const path: string[] = []
  for (let p = parentOfBookmark(list, id); p; p = parentOfBookmark(list, p.id)) path.unshift(p.id)
  return path
}
/** A remembered folder while it is still there, else '' — the bar (deleted since, or never one). */
export const folderOrBar = (list: Bookmark[], id: string): string => (id && findBookmark(list, (b) => b.id === id)?.children ? id : '')
/** The shut folders without the ones `folder` is inside: the chosen place is in sight. */
export function shutAround(list: Bookmark[], shut: readonly string[], folder: string): string[] {
  const path = bookmarkPath(list, folder)
  return shut.filter((id) => !path.includes(id))
}
/** The remembered shut folders after one is shut or opened (those deleted since are dropped). */
export const withFolderShut = (list: Bookmark[], shut: readonly string[], id: string, on: boolean): string[] => [...shut.filter((x) => x !== id && folderOrBar(list, x)), ...(on ? [id] : [])]
/** The bookmarks with an address, folders opened (at most `max`). */
export function flatBookmarks(list: Bookmark[], max: number): Bookmark[] {
  const out: Bookmark[] = []
  const walk = (l: Bookmark[]) => l.forEach((b) => (b.url ? out.push(b) : b.children && walk(b.children)))
  walk(list)
  return out.slice(0, max)
}
const hostOf = (url?: string): string => (url && /^https?:/i.test(url) && URL.canParse(url) ? new URL(url).host : '')
/** Two addresses of one site (its host). */
export const sameSite = (a?: string, b?: string): boolean => !!hostOf(a) && hostOf(a) === hostOf(b)
/** The tab that knows a bookmark's icon: showing its page; else led by its address elsewhere on its site; else, for a bookmark with none, any page of its site that has one. */
const tabKnowing = (b: Bookmark, tabs: BrowserTab[]): BrowserTab | undefined =>
  tabs.find((t) => t.url === b.url) ?? tabs.find((t) => t.from === b.url && sameSite(t.url, b.url)) ?? (b.icon ? undefined : tabs.find((t) => t.favicon && sameSite(t.url, b.url)))
/**
 * The bookmarks' icons as their pages have them, by the tabs whose icon is known: the page's icon (one missing given,
 * another's put right), or none when the page has none ('' — another's taken away). The new tree, or none when
 * nothing changed.
 */
export function withTabIcons(list: Bookmark[], tabs: BrowserTab[]): Bookmark[] | undefined {
  let changed = false
  const known = tabs.filter((t) => t.favicon !== undefined)
  const fill = (l: Bookmark[]): Bookmark[] =>
    l.map((b) => {
      if (b.children) return { ...b, children: fill(b.children) }
      const t = b.url ? tabKnowing(b, known) : undefined
      if (!t || (t.favicon || undefined) === b.icon) return b
      changed = true
      if (!t.favicon) {
        const { icon: _gone, ...rest } = b
        return rest
      }
      return { ...b, icon: t.favicon }
    })
  const next = fill(list)
  return changed ? next : undefined
}
