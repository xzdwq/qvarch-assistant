import { describe, expect, it } from 'vitest'
import { addToGroup, dragTabTo, dropOnTab, groupOf, itemSpan, leaveGroup, mergeStrip, newGroup, normalizeStrip, pinTab, stripItems, ungroup, unpinTab, type StripPane } from '../../src/shared/browser/tabStrip'

const pane = (tabs: string[], extra: Partial<StripPane> = {}): StripPane => ({ tabs: [...tabs], ...extra })

describe('the browser\'s strip of tabs: pinned tabs', () => {
  it('a pinned tab goes to the end of the pinned ones, first in the strip', () => {
    const p = pane(['a', 'b', 'c', 'd'])
    pinTab(p, 'c')
    pinTab(p, 'a')
    expect(p.tabs).toEqual(['c', 'a', 'b', 'd'])
    expect(p.pinned).toEqual(['c', 'a'])
  })
  it('unpinned — the first of the other tabs', () => {
    const p = pane(['a', 'b', 'c'])
    pinTab(p, 'b')
    pinTab(p, 'c')
    unpinTab(p, 'b')
    expect(p.tabs).toEqual(['c', 'b', 'a'])
    expect(p.pinned).toEqual(['c'])
  })
  it('a pinned tab leaves its group; it cannot be grouped', () => {
    const p = pane(['a', 'b', 'c'])
    newGroup(p, ['a', 'b'], 'g')
    pinTab(p, 'b')
    expect(groupOf(p, 'b')).toBeUndefined()
    expect(groupOf(p, 'a')?.tabs).toEqual(['a'])
    expect(newGroup(p, ['b'], 'g2')).toBeUndefined()
    addToGroup(p, 'b', 'g')
    expect(groupOf(p, 'b')).toBeUndefined()
  })
  it('dragged: a pinned tab stays among the pinned, another stays after them', () => {
    const p = pane(['a', 'b', 'c', 'd'], { pinned: ['a', 'b'] })
    dragTabTo(p, 'b', 3)
    expect(p.tabs).toEqual(['a', 'b', 'c', 'd'])
    dragTabTo(p, 'd', 0)
    expect(p.tabs).toEqual(['a', 'b', 'd', 'c'])
  })
  it('a pinned tab closed — forgotten', () => {
    const p = pane(['a', 'b'], { pinned: ['a'] })
    p.tabs = ['b']
    normalizeStrip(p)
    expect(p.pinned).toEqual([])
  })
})

describe('the browser\'s strip of tabs: groups', () => {
  it('a new group stands where its first tab is, its tabs together', () => {
    const p = pane(['a', 'b', 'c', 'd'], { active: 'd' })
    newGroup(p, ['d', 'b'], 'g')
    expect(p.tabs).toEqual(['a', 'b', 'd', 'c'])
    expect(p.groups?.[0]).toMatchObject({ id: 'g', tabs: ['b', 'd'], last: 'd', color: 'blue' })
  })
  it('each new group takes a colour no other has', () => {
    const p = pane(['a', 'b', 'c'])
    newGroup(p, ['a'], 'g1')
    newGroup(p, ['b'], 'g2')
    expect(p.groups?.map((g) => g.color)).toEqual(['blue', 'green'])
  })
  it('the last tab shown in a group is remembered (another one if it closes)', () => {
    const p = pane(['a', 'b', 'c'])
    newGroup(p, ['a', 'b'], 'g')
    p.active = 'b'
    normalizeStrip(p)
    p.active = 'c'
    normalizeStrip(p)
    expect(p.groups?.[0].last).toBe('b')
    p.tabs = ['a', 'c']
    normalizeStrip(p)
    expect(p.groups?.[0].last).toBe('a')
  })
  it('a tab added goes after the group\'s last; one leaving — right after the group', () => {
    const p = pane(['a', 'b', 'c', 'd'])
    newGroup(p, ['a', 'b'], 'g')
    addToGroup(p, 'd', 'g')
    expect(p.tabs).toEqual(['a', 'b', 'd', 'c'])
    leaveGroup(p, 'a')
    expect(p.tabs).toEqual(['b', 'd', 'a', 'c'])
    expect(groupOf(p, 'a')).toBeUndefined()
  })
  it('an empty group goes; ungrouped — the tabs stay where they are', () => {
    const p = pane(['a', 'b', 'c'])
    newGroup(p, ['b'], 'g')
    leaveGroup(p, 'b')
    expect(p.groups).toEqual([])
    newGroup(p, ['a', 'b'], 'g2')
    ungroup(p, 'g2')
    expect(p.groups).toEqual([])
    expect(p.tabs).toEqual(['a', 'b', 'c'])
  })
  it('a tab placed between two tabs of a group joins it (a link opened from a grouped tab)', () => {
    const p = pane(['a', 'b', 'c'])
    newGroup(p, ['a', 'b'], 'g')
    p.tabs = ['a', 'x', 'b', 'c']
    normalizeStrip(p)
    expect(groupOf(p, 'x')?.id).toBe('g')
  })
  it('dragged inside the group — reordered there; dragged out of it — leaves it', () => {
    const p = pane(['a', 'b', 'c', 'd'])
    newGroup(p, ['a', 'b', 'c'], 'g')
    dragTabTo(p, 'c', 0)
    expect(p.tabs).toEqual(['c', 'a', 'b', 'd'])
    expect(groupOf(p, 'c')?.id).toBe('g')
    dragTabTo(p, 'a', 3)
    expect(p.tabs).toEqual(['c', 'b', 'd', 'a'])
    expect(groupOf(p, 'a')).toBeUndefined()
  })
  it('dropped between two tabs of another group — joins that one', () => {
    const p = pane(['a', 'b', 'c', 'd'])
    newGroup(p, ['a', 'b'], 'g1')
    newGroup(p, ['d'], 'g2')
    dragTabTo(p, 'd', 1)
    expect(groupOf(p, 'd')?.id).toBe('g1')
    expect(p.groups?.map((g) => g.id)).toEqual(['g1'])
  })
  it('a tab dropped onto another: into its group, or a new group of the two', () => {
    const p = pane(['a', 'b', 'c'])
    dropOnTab(p, 'c', 'a', 'g')
    expect(groupOf(p, 'a')?.tabs).toEqual(['a', 'c'])
    expect(p.tabs).toEqual(['a', 'c', 'b'])
    dropOnTab(p, 'b', 'c', 'g2')
    expect(groupOf(p, 'b')?.id).toBe('g')
    expect(p.groups).toHaveLength(1)
  })
  it('two panes joined: their pinned tabs and groups kept', () => {
    const a = pane(['a', 'b'], { pinned: ['b'] })
    const b = pane(['c', 'd'])
    newGroup(b, ['c', 'd'], 'g')
    a.tabs.push(...b.tabs)
    mergeStrip(a, b)
    expect(a.tabs).toEqual(['b', 'a', 'c', 'd'])
    expect(groupOf(a, 'd')?.id).toBe('g')
  })
})

describe('the browser\'s strip of tabs as drawn', () => {
  it('a folded group is one item standing for its tabs; an open one — its head, then its tabs', () => {
    const p = pane(['p', 'a', 'b', 'c'], { pinned: ['p'] })
    newGroup(p, ['a', 'b'], 'g')
    const folded = stripItems(p)
    expect(folded.map((i) => (i.kind === 'tab' ? i.id : `[${i.group.id}]`))).toEqual(['p', '[g]', 'c'])
    expect(folded.map(itemSpan)).toEqual([1, 2, 1])
    const open = stripItems(p, 'g')
    expect(open.map((i) => (i.kind === 'tab' ? i.id : `[${i.group.id}]`))).toEqual(['p', '[g]', 'a', 'b', 'c'])
    expect(open.map(itemSpan)).toEqual([1, 0, 1, 1, 1])
  })
})
