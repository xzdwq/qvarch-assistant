import { describe, expect, it } from 'vitest'
import { cleanSplit, mainAfterSplit, NO_SPLIT, SPLIT_SIZE, splitSizeAt } from '../../src/shared/appSplit'

describe('the main window\'s split', () => {
  it('kept as read: a sensible one stays, the rest — the defaults, the share within its bounds', () => {
    expect(cleanSplit({ section: 'notebook', side: 'top', size: 0.3 })).toEqual({ section: 'notebook', side: 'top', size: 0.3 })
    expect(cleanSplit(null)).toEqual(NO_SPLIT)
    expect(cleanSplit({ section: '', side: 'diagonal', size: 'x' })).toEqual(NO_SPLIT)
    expect(cleanSplit({ size: 5 }).size).toBe(SPLIT_SIZE.max)
    expect(cleanSplit({ size: -1 }).size).toBe(SPLIT_SIZE.min)
  })
  it('the edge dragged: the share by the side the area stands on', () => {
    const box = { left: 100, top: 50, width: 1000, height: 500 }
    expect(splitSizeAt('right', box, { x: 700, y: 0 })).toBeCloseTo(0.4)
    expect(splitSizeAt('left', box, { x: 400, y: 0 })).toBeCloseTo(0.3)
    expect(splitSizeAt('bottom', box, { x: 0, y: 400 })).toBeCloseTo(0.3)
    expect(splitSizeAt('top', box, { x: 0, y: 300 })).toBeCloseTo(0.5)
    expect(splitSizeAt('right', box, { x: 1090, y: 0 })).toBe(SPLIT_SIZE.min)
    expect(splitSizeAt('left', box, { x: 1090, y: 0 })).toBe(SPLIT_SIZE.max)
    // (a box of no height yet — the start share, not a jump to an edge)
    expect(splitSizeAt('top', { ...box, height: 0 }, { x: 0, y: 300 })).toBe(SPLIT_SIZE.start)
  })
  it('the main area\'s section gone into the split: the one shown before, else the first other of the bar', () => {
    const bar = ['work', 'notebook', 'browser', 'tools']
    expect(mainAfterSplit('notebook', 'browser', bar)).toBe('browser')
    expect(mainAfterSplit('notebook', 'settings', bar)).toBe('settings')
    expect(mainAfterSplit('notebook', 'notebook', bar)).toBe('work')
    expect(mainAfterSplit('work', undefined, bar)).toBe('notebook')
    expect(mainAfterSplit('work', 'http', bar)).toBe('notebook')
  })
})
