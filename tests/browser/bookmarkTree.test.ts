import { describe, expect, it } from 'vitest'
import type { Bookmark, BrowserTab } from '../../src/shared/browser'
import { bookmarkPath, changeBookmark, findBookmark, folderOrBar, folderTreeRows, flatBookmarks, insertBookmark, parentOfBookmark, sameSite, shutAround, withFolderShut, withoutBookmarks, withTabIcons } from '../../src/shared/browser/bookmarkTree'

/** A bar: a page, a folder (a page, a folder inside it with a page), another page. */
const tree = (): Bookmark[] => [
  { id: 'a', title: 'A', url: 'https://a.test/' },
  {
    id: 'f',
    title: 'Work',
    children: [
      { id: 'b', title: 'B', url: 'https://b.test/' },
      { id: 'g', title: 'Docs', children: [{ id: 'c', title: 'C', url: 'https://c.test/' }] },
    ],
  },
  { id: 'd', title: 'D', url: 'https://d.test/' },
]
const ids = (l: Bookmark[]): unknown[] => l.map((b) => (b.children ? [b.id, ids(b.children)] : b.id))

describe('the bookmarks tree', () => {
  it('finds at any depth; its folder', () => {
    expect(findBookmark(tree(), (b) => b.url === 'https://c.test/')?.id).toBe('c')
    expect(findBookmark(tree(), (b) => b.id === 'none')).toBeUndefined()
    expect(parentOfBookmark(tree(), 'c')?.id).toBe('g')
    expect(parentOfBookmark(tree(), 'b')?.id).toBe('f')
    expect(parentOfBookmark(tree(), 'a')).toBeUndefined()
  })
  it('takes out at any depth, the old tree untouched', () => {
    const t = tree()
    expect(ids(withoutBookmarks(t, (b) => b.id === 'c' || b.id === 'a'))).toEqual([['f', ['b', ['g', []]]], 'd'])
    expect(ids(t)).toEqual(['a', ['f', ['b', ['g', ['c']]]], 'd'])
  })
  it('puts into the bar or a folder, at a place or the end', () => {
    const x: Bookmark = { id: 'x', title: 'X', url: 'https://x.test/' }
    expect(ids(insertBookmark(tree(), undefined, x))).toEqual(['a', ['f', ['b', ['g', ['c']]]], 'd', 'x'])
    expect(ids(insertBookmark(tree(), undefined, x, 1))).toEqual(['a', 'x', ['f', ['b', ['g', ['c']]]], 'd'])
    expect(ids(insertBookmark(tree(), 'g', x, 0))).toEqual(['a', ['f', ['b', ['g', ['x', 'c']]]], 'd'])
    expect(ids(insertBookmark(tree(), 'f', x, 99))).toEqual(['a', ['f', ['b', ['g', ['c']], 'x']], 'd'])
  })
  it('changed: keeps its place in its list; another folder — to its end; a new one — added', () => {
    const f = { ...findBookmark(tree(), (b) => b.id === 'f')!, title: 'F2' }
    const renamed = changeBookmark(tree(), f)
    expect(ids(renamed)).toEqual(ids(tree()))
    expect(renamed[1].title).toBe('F2')
    const b: Bookmark = { id: 'b', title: 'B2', url: 'https://b.test/' }
    expect(ids(changeBookmark(tree(), b, 'f'))).toEqual(ids(tree()))
    expect(ids(changeBookmark(tree(), b, 'g'))).toEqual(['a', ['f', [['g', ['c', 'b']]]], 'd'])
    expect(ids(changeBookmark(tree(), b))).toEqual(['a', ['f', [['g', ['c']]]], 'd', 'b'])
    expect(ids(changeBookmark(tree(), { ...b, id: 'x' }, 'f'))).toEqual(['a', ['f', ['b', ['g', ['c']], 'x']], 'd'])
  })
  it('its folders as a tree (shut ones hide theirs, a moved folder never into itself); its pages flat', () => {
    expect(folderTreeRows(tree(), new Set())).toEqual([
      { id: 'f', title: 'Work', depth: 0, branches: true, open: true },
      { id: 'g', title: 'Docs', depth: 1, branches: false, open: false },
    ])
    expect(folderTreeRows(tree(), new Set(['f'])).map((r) => [r.id, r.open])).toEqual([['f', false]])
    // the folder moved: it and all inside it are not places to go; a folder left with none inside — no branches
    expect(folderTreeRows(tree(), new Set(), 'f')).toEqual([])
    expect(folderTreeRows(tree(), new Set(), 'g')).toEqual([{ id: 'f', title: 'Work', depth: 0, branches: false, open: false }])
    expect(bookmarkPath(tree(), 'c')).toEqual(['f', 'g'])
    expect(bookmarkPath(tree(), 'a')).toEqual([])
    expect(flatBookmarks(tree(), 10).map((b) => b.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(flatBookmarks(tree(), 2).map((b) => b.id)).toEqual(['a', 'b'])
  })
  it('the remembered place: a folder still there, else the bar; its way in opened, other shut folders kept', () => {
    expect(folderOrBar(tree(), 'g')).toBe('g')
    // (gone, a page, the bar itself)
    expect(['none', 'a', ''].map((id) => folderOrBar(tree(), id))).toEqual(['', '', ''])
    expect(shutAround(tree(), ['f', 'x'], 'g')).toEqual(['x'])
    // the chosen folder itself may stay shut
    expect(shutAround(tree(), ['f', 'g'], 'f')).toEqual(['f', 'g'])
    expect(shutAround(tree(), ['f'], '')).toEqual(['f'])
  })
  it('a folder shut or opened is remembered once; deleted ones forgotten', () => {
    expect(withFolderShut(tree(), ['g'], 'f', true)).toEqual(['g', 'f'])
    expect(withFolderShut(tree(), ['f', 'g'], 'f', true)).toEqual(['g', 'f'])
    expect(withFolderShut(tree(), ['f', 'gone'], 'f', false)).toEqual([])
  })
  it('a bookmark without an icon takes it from a tab of its page; nothing new — none', () => {
    const tab = (url: string, favicon?: string) => ({ id: url, url, title: '', loading: false, canBack: false, canFwd: false, zoom: 100, favicon }) as BrowserTab
    const next = withTabIcons(tree(), [tab('https://c.test/', 'data:image/png;base64,AA'), tab('https://d.test/')])
    expect(findBookmark(next!, (b) => b.id === 'c')?.icon).toBe('data:image/png;base64,AA')
    expect(findBookmark(next!, (b) => b.id === 'd')?.icon).toBeUndefined()
    expect(withTabIcons(tree(), [tab('https://d.test/')])).toBeUndefined()
    // another page's icon given before — put right by the page's own; the same one — nothing new
    const fixed = withTabIcons(next!, [tab('https://c.test/', 'data:image/png;base64,BB')])
    expect(findBookmark(fixed!, (b) => b.id === 'c')?.icon).toBe('data:image/png;base64,BB')
    expect(withTabIcons(fixed!, [tab('https://c.test/', 'data:image/png;base64,BB')])).toBeUndefined()
    // the page has none: another's taken away; not known yet — left as it is
    const none = withTabIcons(fixed!, [tab('https://c.test/', '')])
    expect(findBookmark(none!, (b) => b.id === 'c')?.icon).toBeUndefined()
    expect(withTabIcons(fixed!, [tab('https://c.test/')])).toBeUndefined()
  })
  it('led elsewhere by its address: the icon is taken on its own site only; another page of the site — for one with none', () => {
    const tab = (url: string, favicon: string, from?: string) => ({ id: url, url, title: '', favicon, from }) as BrowserTab
    const wrong = [{ id: 'a', title: 'A', url: 'https://a.test/', icon: 'data:image/png;base64,ZZ' }]
    expect(withTabIcons(wrong, [tab('https://sso.test/login', 'data:image/png;base64,SS', 'https://a.test/')])).toBeUndefined()
    expect(withTabIcons(wrong, [tab('https://a.test/other', 'data:image/png;base64,AA')])).toBeUndefined()
    expect(withTabIcons(wrong, [tab('https://a.test/home', 'data:image/png;base64,AA', 'https://a.test/')])?.[0].icon).toBe('data:image/png;base64,AA')
    expect(withTabIcons([{ id: 'a', title: 'A', url: 'https://a.test/' }], [tab('https://b.test/', 'data:image/png;base64,BB'), tab('https://a.test/x', 'data:image/png;base64,AA')])?.[0].icon).toBe('data:image/png;base64,AA')
    expect([sameSite('about:blank', 'about:blank'), sameSite('https://a.test/x', 'https://a.test/'), sameSite('https://a.test', 'https://b.test')]).toEqual([false, true, false])
  })
})
