import { describe, expect, it } from 'vitest'
import { FOLDER_POPUP, folderItemMenu, folderPopupBounds, nativeFolderMenu, screenToPage } from '../../src/shared/browser/bookmarkMenu'
import { moveBookmark } from '../../src/shared/browser/bookmarkTree'
import type { Bookmark } from '../../src/shared/browser'

const link = (id: string): Bookmark => ({ id, title: id, url: `https://example.test/${id}` })
const ids = (list: Bookmark[]): unknown[] => list.map((b) => (b.children ? { [b.id]: ids(b.children) } : b.id))
const work = { x: 0, y: 0, width: 1920, height: 1040 }

describe('folderPopupBounds', () => {
  it('under the chip from its left edge, as big as its rows', () => {
    expect(folderPopupBounds({ x: 300, top: 70, bottom: 94 }, { w: 280, h: 200 }, work)).toEqual({ x: 300, y: 94, width: 280, height: 200 })
  })
  it('a long folder: no taller than the cap (it scrolls inside)', () => {
    expect(folderPopupBounds({ x: 300, top: 70, bottom: 94 }, { w: 280, h: 4000 }, work).height).toBe(FOLDER_POPUP.maxH)
  })
  it('narrow and wide titles: within the width limits', () => {
    expect(folderPopupBounds({ x: 0, top: 70, bottom: 94 }, { w: 90, h: 50 }, work).width).toBe(FOLDER_POPUP.minW)
    expect(folderPopupBounds({ x: 0, top: 70, bottom: 94 }, { w: 900, h: 50 }, work).width).toBe(FOLDER_POPUP.maxW)
  })
  it('at the right edge: moved left to stay on the screen', () => {
    const r = folderPopupBounds({ x: 1900, top: 70, bottom: 94 }, { w: 300, h: 100 }, work)
    expect(r.x + r.width).toBe(work.width - FOLDER_POPUP.edge)
  })
  it('no room below and more above: over the chip', () => {
    expect(folderPopupBounds({ x: 10, top: 900, bottom: 924 }, { w: 300, h: 400 }, work)).toEqual({ x: 10, y: 500, width: 300, height: 400 })
  })
  it('little room either way: the bigger side, shorter', () => {
    const r = folderPopupBounds({ x: 10, top: 200, bottom: 224 }, { w: 300, h: 500 }, { x: 0, y: 0, width: 1920, height: 600 })
    expect(r).toEqual({ x: 10, y: 224, width: 300, height: 600 - FOLDER_POPUP.edge - 224 })
  })
  it('a second screen: by its own work area', () => {
    const r = folderPopupBounds({ x: -1500, top: 70, bottom: 94 }, { w: 300, h: 100 }, { x: -1920, y: 0, width: 1920, height: 1040 })
    expect(r).toEqual({ x: -1500, y: 94, width: 300, height: 100 })
  })
})

describe('folderItemMenu', () => {
  it('a bookmark: a new tab, the system browser, its address copied, change, delete, a new folder here', () => {
    const m = folderItemMenu(link('a'), 'f')
    expect(m.map((e) => (e === '-' ? '-' : e.label))).toEqual(['Открыть в новой вкладке', 'Открыть в системном браузере', 'Копировать адрес', '-', 'Изменить…', 'Удалить', '-', 'Новая папка…'])
    expect(m[0]).toMatchObject({ pick: { action: 'open', id: 'a', newTab: true } })
    expect(m[1]).toMatchObject({ pick: { action: 'external', id: 'a' } })
    expect(m[2]).toMatchObject({ pick: { action: 'copy', id: 'a' } })
    expect(m[7]).toMatchObject({ pick: { action: 'newFolder', id: 'f' } })
  })
  it('a folder: open all (only with bookmarks inside), rename, delete', () => {
    const m = folderItemMenu({ id: 'g', title: 'G', children: [link('a'), link('b'), { id: 'h', title: 'H', children: [] }] }, 'f')
    expect(m.map((e) => (e === '-' ? '-' : e.label))).toEqual(['Открыть все (2)', '-', 'Переименовать…', 'Удалить папку', '-', 'Новая папка…'])
    expect(folderItemMenu({ id: 'g', title: 'G', children: [] }, 'f').map((e) => (e === '-' ? '-' : e.label))[0]).toBe('Переименовать…')
  })
  it('the empty place: a new folder only', () => {
    expect(folderItemMenu(undefined, 'f')).toEqual([{ label: 'Новая папка…', pick: { action: 'newFolder', id: 'f' } }])
  })
})

describe('nativeFolderMenu', () => {
  it('bookmarks open, deeper folders as submenus, «Открыть все» with more than one', () => {
    const m = nativeFolderMenu({ id: 'f', title: 'F', children: [link('a'), { id: 'g', title: 'G', children: [link('b')] }, link('c')] })
    expect(m).toEqual([
      { label: 'a', pick: { action: 'open', id: 'a' } },
      { label: 'G', sub: [{ label: 'b', pick: { action: 'open', id: 'b' } }] },
      { label: 'c', pick: { action: 'open', id: 'c' } },
      '-',
      { label: 'Открыть все (2)', pick: { action: 'openAll', id: 'f' } },
    ])
  })
  it('empty folders say so; a long or multi-line title — one line, cut', () => {
    expect(nativeFolderMenu({ id: 'f', title: 'F', children: [] })).toEqual([{ label: 'Пусто', disabled: true }])
    expect(nativeFolderMenu({ id: 'f', title: 'F', children: [{ id: 'g', title: '', children: [] }] })).toEqual([{ label: 'Папка', sub: [{ label: 'Пусто', disabled: true }] }])
    const [e] = nativeFolderMenu({ id: 'f', title: 'F', children: [{ id: 'x', title: 'a\n' + 'b'.repeat(100), url: 'https://t.test/' }] })
    expect(e).toMatchObject({ pick: { action: 'open', id: 'x' } })
    const label = (e as { label: string }).label
    expect(label.length).toBe(70)
    expect(label.startsWith('a b')).toBe(true)
    expect(label.endsWith('…')).toBe(true)
  })
  it('a bookmark without a title — its address', () => {
    expect(nativeFolderMenu({ id: 'f', title: 'F', children: [{ id: 'x', title: '', url: 'https://t.test/' }] })).toEqual([{ label: 'https://t.test/', pick: { action: 'open', id: 'x' } }])
  })
})

describe('moveBookmark', () => {
  const tree = (): Bookmark[] => [link('a'), { id: 'f', title: 'F', children: [link('b'), link('c'), link('d'), { id: 'g', title: 'G', children: [link('e')] }] }]
  it('down the same folder: its own place left counted', () => {
    expect(ids(moveBookmark(tree(), 'b', { folder: 'f', at: 3 }))).toEqual(['a', { f: ['c', 'd', 'b', { g: ['e'] }] }])
  })
  it('up the same folder', () => {
    expect(ids(moveBookmark(tree(), 'd', { folder: 'f', at: 0 }))).toEqual(['a', { f: ['d', 'b', 'c', { g: ['e'] }] }])
  })
  it('into a folder: at its end', () => {
    expect(ids(moveBookmark(tree(), 'b', { into: 'g' }))).toEqual(['a', { f: ['c', 'd', { g: ['e', 'b'] }] }])
  })
  it('from a folder to the bar', () => {
    expect(ids(moveBookmark(tree(), 'c', { at: 1 }))).toEqual(['a', 'c', { f: ['b', 'd', { g: ['e'] }] }])
  })
  it('along the bar', () => {
    expect(ids(moveBookmark(tree(), 'a', { at: 2 }))).toEqual([{ f: ['b', 'c', 'd', { g: ['e'] }] }, 'a'])
  })
  it('a folder never into itself or deeper inside itself', () => {
    const t = tree()
    expect(moveBookmark(t, 'f', { into: 'f' })).toBe(t)
    expect(moveBookmark(t, 'f', { into: 'g' })).toBe(t)
    expect(moveBookmark(t, 'f', { folder: 'g', at: 0 })).toBe(t)
  })
  it('a bookmark not there: the tree as it was', () => {
    const t = tree()
    expect(moveBookmark(t, 'zz', { at: 0 })).toBe(t)
  })
  it('a bookmark dragged out of a folder onto the bar: at its place there', () => {
    const t = tree()
    expect(ids(moveBookmark(t, 'e', { at: 1 }))).toEqual(['a', 'e', { f: ['b', 'c', 'd', { g: [] }] }])
  })
})

describe('screenToPage', () => {
  const content = { x: 100, y: 50, width: 800, height: 600 }
  it('a point over the window: in its page', () => {
    expect(screenToPage({ x: 150, y: 70 }, content)).toEqual({ x: 50, y: 20 })
  })
  it('the page zoomed: in its own units', () => {
    expect(screenToPage({ x: 300, y: 250 }, content, 2)).toEqual({ x: 100, y: 100 })
  })
  it('a point beside the window: none', () => {
    expect(screenToPage({ x: 99, y: 70 }, content)).toBeUndefined()
    expect(screenToPage({ x: 150, y: 650 }, content)).toBeUndefined()
  })
})
