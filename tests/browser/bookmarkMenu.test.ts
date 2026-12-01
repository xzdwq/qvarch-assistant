import { describe, expect, it } from 'vitest'
import { FOLDER_POPUP, folderItemMenu, folderPopupBounds } from '../../src/shared/browser/bookmarkMenu'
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
  it('a bookmark: a new tab, change, delete, a new folder here', () => {
    const m = folderItemMenu(link('a'), 'f')
    expect(m.map((e) => (e === '-' ? '-' : e.label))).toEqual(['Открыть в новой вкладке', '-', 'Изменить…', 'Удалить', '-', 'Новая папка…'])
    expect(m[0]).toMatchObject({ pick: { action: 'open', id: 'a', newTab: true } })
    expect(m[5]).toMatchObject({ pick: { action: 'newFolder', id: 'f' } })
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
})
