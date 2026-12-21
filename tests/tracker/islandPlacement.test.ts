import { describe, expect, it } from 'vitest'
import { ISLAND_PILL, ISLAND_WINDOW } from '../../src/shared/island'
import { defaultPill, islandLayoutFor, islandWindowPos, layoutChanged, nearContent, pillAfterDrag, rectsIntersect, sideTop, stuckPill } from '../../src/shared/tracker/islandPlacement'

const wa = { x: 0, y: 0, width: 1920, height: 1040 }

describe('island placement', () => {
  it('tells overlapping rectangles apart from touching ones', () => {
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true)
    expect(rectsIntersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false)
  })
  it('centres a new pill at the top of the work area', () => {
    expect(defaultPill(wa)).toEqual({ x: Math.round((1920 - ISLAND_PILL.width) / 2), y: 6 })
  })
  it('slides a pill stuck to the top / bottom along the edge, kept on the screen', () => {
    expect(stuckPill('top', wa, 5, 500)).toEqual({ x: 0, y: 0 })
    expect(stuckPill('bottom', wa, 5000, 500)).toEqual({ x: 1920 - ISLAND_PILL.width, y: 1040 - ISLAND_PILL.height })
    expect(stuckPill('left', wa, 5, 500.4)).toEqual({ x: 0, y: 500 })
    expect(stuckPill('right', wa, 5, 500)).toEqual({ x: 1919, y: 500 })
  })
  it('grows a floating island upward only when it does not fit below', () => {
    expect(islandLayoutFor(undefined, { x: 100, y: 10 }, wa)).toEqual({ up: false })
    expect(islandLayoutFor(undefined, { x: 100, y: 900 }, wa)).toEqual({ up: true })
    expect(islandLayoutFor('bottom', { x: 100, y: 900 }, wa)).toEqual({ up: true, dock: 'bottom' })
  })
  it('puts a side pill at its centre within the window kept on the screen', () => {
    expect(sideTop(wa, 100)).toBe(0)
    expect(sideTop(wa, 1000)).toBe(1040 - ISLAND_WINDOW.height)
    expect(islandLayoutFor('left', { x: 0, y: 100 }, wa)).toEqual({ up: false, dock: 'left', offset: 100 })
  })
  it('places the window around the pill per dock', () => {
    const pill = { x: 400, y: 300 }
    const cx = 400 - (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2
    expect(islandWindowPos(undefined, pill, wa, false)).toEqual({ x: cx, y: 300 })
    expect(islandWindowPos(undefined, pill, wa, true)).toEqual({ x: cx, y: 300 + ISLAND_PILL.height - ISLAND_WINDOW.height })
    expect(islandWindowPos('right', pill, wa, false)).toEqual({ x: 1920 - ISLAND_WINDOW.width, y: 0 })
    expect(islandWindowPos('bottom', pill, wa, false)).toEqual({ x: cx, y: 1040 - ISLAND_WINDOW.height })
  })
  it('keeps the pill where a drag let it go: stuck, unstuck or floating', () => {
    const base = { wa, c: { x: 800, y: 500 }, win: { x: 100, y: 200 }, up: false }
    expect(pillAfterDrag({ ...base, dock: 'left', wasDocked: false })).toEqual({ x: 0, y: 500 })
    expect(pillAfterDrag({ ...base, dock: undefined, wasDocked: true })).toEqual({ x: 800 - ISLAND_PILL.width / 2, y: 500 - ISLAND_PILL.height / 2 })
    expect(pillAfterDrag({ ...base, dock: undefined, wasDocked: false })).toEqual({ x: 100 + (ISLAND_WINDOW.width - ISLAND_PILL.width) / 2, y: 200 })
    expect(pillAfterDrag({ ...base, dock: undefined, wasDocked: false, up: true }).y).toBe(200 + ISLAND_WINDOW.height - ISLAND_PILL.height)
  })
  it('notices a layout change and the cursor near the content', () => {
    expect(layoutChanged({ up: false }, { up: false })).toBe(false)
    expect(layoutChanged({ up: false, dock: 'left', offset: 1 }, { up: false, dock: 'left', offset: 2 })).toBe(true)
    const r = { x: 25, y: 0, width: 750, height: 70 }
    expect(nearContent({ x: 100 + 25 - 48, y: 200 }, { x: 100, y: 200 }, r, 48)).toBe(true)
    expect(nearContent({ x: 100 + 25 - 49, y: 200 }, { x: 100, y: 200 }, r, 48)).toBe(false)
  })
})
