import { describe, expect, it } from 'vitest'
import { cleanSession } from '../../src/shared/browser/session'
import { dropIndex, middleItem, type DropItem } from '../../src/shared/browser/tabDrop'
import { clampTabColumn, iconsOnly, isTabsPlace, TAB_COLUMN } from '../../src/shared/browser/tabsPlace'
import { itemSpan, newGroup, stripItems, type StripPane } from '../../src/shared/browser/tabStrip'

describe('the column of tabs: groups folded on their own', () => {
  const pane = (): StripPane => {
    const p: StripPane = { tabs: ['a', 'b', 'c', 'd', 'e'], active: 'c' }
    newGroup(p, ['b', 'c'], 'g1')
    newGroup(p, ['d', 'e'], 'g2')
    return p
  }
  const names = (p: StripPane) => stripItems(p, (g) => !g.folded, true).map((i) => (i.kind === 'tab' ? i.id : `[${i.group.id}]`))
  it('every group not folded shows its tabs', () => {
    expect(names(pane())).toEqual(['a', '[g1]', 'b', 'c', '[g2]', 'd', 'e'])
  })
  it('a folded group keeps the shown tab in sight; its head stands for the rest', () => {
    const p = pane()
    p.groups!.forEach((g) => (g.folded = true))
    expect(names(p)).toEqual(['a', '[g1]', 'c', '[g2]'])
    expect(stripItems(p, (g) => !g.folded, true).map(itemSpan)).toEqual([1, 1, 1, 2])
  })
  it('kept between runs; anything but true — not folded', () => {
    const groups = [{ name: 'x', color: 'red', tabs: [0], folded: true }, { name: 'y', color: 'red', tabs: [1], folded: 'yes' }]
    const s = cleanSession({ panes: [{ urls: ['https://a.example', 'https://b.example'], active: 0, groups }] })
    expect(s?.panes[0].groups?.map((g) => g.folded)).toEqual([true, undefined])
  })
})

describe('where a dragged tab goes', () => {
  const box = (x: number, y: number, w: number, h: number, span = 1): DropItem => ({ x, y, w, h, span })
  it('a row: by the items\' middles; a folded group counts for all its tabs', () => {
    const row = [box(0, 0, 100, 30), box(100, 0, 100, 30, 3), box(200, 0, 100, 30)]
    expect(dropIndex(row, { x: 40, y: 5 }, 'row', 300)).toBe(0)
    expect(dropIndex(row, { x: 160, y: 5 }, 'row', 300)).toBe(4)
    expect(dropIndex(row, { x: 999, y: 5 }, 'row', 300)).toBe(5)
  })
  // two pinned icons on one line, one on the next, then two tabs
  const column = [box(0, 0, 36, 30), box(38, 0, 36, 30), box(0, 32, 36, 30), box(0, 64, 76, 30), box(0, 96, 76, 30)]
  it('a column: sideways among the pinned icons, downwards among the lines', () => {
    expect(dropIndex(column, { x: 50, y: 10 }, 'column', 76)).toBe(1)
    expect(dropIndex(column, { x: 70, y: 10 }, 'column', 76)).toBe(2)
    expect(dropIndex(column, { x: 5, y: 40 }, 'column', 76)).toBe(2)
    expect(dropIndex(column, { x: 5, y: 70 }, 'column', 76)).toBe(3)
    expect(dropIndex(column, { x: 5, y: 85 }, 'column', 76)).toBe(4)
    expect(dropIndex(column, { x: 5, y: 500 }, 'column', 76)).toBe(5)
  })
  it('a column so narrow that an icon takes its line: downwards for the pinned too', () => {
    const narrow = [box(0, 0, 36, 30), box(0, 32, 36, 30)]
    expect(dropIndex(narrow, { x: 2, y: 25 }, 'column', 38)).toBe(1)
    expect(dropIndex(narrow, { x: 30, y: 5 }, 'column', 38)).toBe(0)
  })
  it('the middle of an item — into its group; its edges — the order', () => {
    expect(middleItem(column, { x: 5, y: 79 }, 'column', 76)).toBe(column[3])
    expect(middleItem(column, { x: 5, y: 66 }, 'column', 76)).toBeUndefined()
    expect(middleItem([box(0, 0, 100, 30)], { x: 50, y: 200 }, 'row', 100)).toBeTruthy()
  })
})

describe('the column\'s place and width', () => {
  it('a width within its bounds; not a number — the first one', () => {
    expect(clampTabColumn(10)).toBe(TAB_COLUMN.min)
    expect(clampTabColumn(9999)).toBe(TAB_COLUMN.max)
    expect(clampTabColumn(200.4)).toBe(200)
    expect(clampTabColumn(NaN)).toBe(TAB_COLUMN.first)
    expect(clampTabColumn('300')).toBe(TAB_COLUMN.first)
  })
  it('narrow — icons alone; an unknown place is none', () => {
    expect(iconsOnly(TAB_COLUMN.min)).toBe(true)
    expect(iconsOnly(TAB_COLUMN.first)).toBe(false)
    expect(isTabsPlace('left')).toBe(true)
    expect(isTabsPlace('bottom')).toBe(false)
  })
})
