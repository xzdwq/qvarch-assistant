import { describe, expect, it } from 'vitest'
import { areaAtTopEdge, bottomCornersOf, PANEL_SIDE_LOOK, PANEL_SIDES, ROW_SIDES, sideAxis, sideOr } from '../../src/shared/panelSides'

describe('panel sides', () => {
  it('lay a panel along the width or the height', () => {
    expect(PANEL_SIDES.map(sideAxis)).toEqual(['row', 'row', 'column', 'column'])
    for (const s of PANEL_SIDES) expect(PANEL_SIDE_LOOK[s].flex.startsWith(sideAxis(s))).toBe(true)
  })
  it('put a panel written after the main area before it only on the left and on top', () => {
    expect(PANEL_SIDES.filter((s) => PANEL_SIDE_LOOK[s].flex.endsWith('reverse'))).toEqual(['left', 'top'])
    // (dragged toward the main area — a panel before it grows, one after it shrinks)
    expect(PANEL_SIDES.map((s) => PANEL_SIDE_LOOK[s].grow)).toEqual([1, -1, 1, -1])
  })
  it('read a kept value back, anything else — the fallback', () => {
    expect(sideOr(ROW_SIDES, 'right', 'left')).toBe('right')
    expect(sideOr(ROW_SIDES, 'top', 'left')).toBe('left')
    expect(sideOr(PANEL_SIDES, undefined, 'right')).toBe('right')
  })
})

describe('the bottom corners an area reaches', () => {
  it('one area — both, but for the side panel’s', () => {
    expect(bottomCornersOf(0, 1, 'right', undefined)).toEqual({ left: true, right: true })
    expect(bottomCornersOf(0, 1, 'right', 'left')).toEqual({ left: false, right: true })
    expect(bottomCornersOf(0, 1, 'right', 'right')).toEqual({ left: true, right: false })
  })
  it('side by side — each its own; the second one may stand on the left', () => {
    expect(bottomCornersOf(0, 2, 'right', undefined)).toEqual({ left: true, right: false })
    expect(bottomCornersOf(1, 2, 'right', undefined)).toEqual({ left: false, right: true })
    expect(bottomCornersOf(1, 2, 'left', undefined)).toEqual({ left: true, right: false })
    expect(bottomCornersOf(1, 2, 'right', 'right')).toEqual({ left: false, right: false })
  })
  it('one over the other — the lower one', () => {
    expect(bottomCornersOf(1, 2, 'bottom', 'left')).toEqual({ left: false, right: true })
    expect(bottomCornersOf(0, 2, 'bottom', undefined)).toEqual({ left: false, right: false })
    expect(bottomCornersOf(0, 2, 'top', undefined)).toEqual({ left: true, right: true })
  })
})

describe('the area whose tab row reaches a top corner', () => {
  it('one area — it', () => {
    expect(areaAtTopEdge('right', 1, 'left')).toBe(0)
  })
  it('side by side — the one on that side', () => {
    expect(areaAtTopEdge('right', 2, 'right')).toBe(1)
    expect(areaAtTopEdge('left', 2, 'right')).toBe(0)
    expect(areaAtTopEdge('right', 2, 'left')).toBe(0)
    expect(areaAtTopEdge('left', 2, 'left')).toBe(1)
  })
  it('one over the other — the upper one, for both corners', () => {
    for (const edge of ROW_SIDES) {
      expect(areaAtTopEdge(edge, 2, 'bottom')).toBe(0)
      expect(areaAtTopEdge(edge, 2, 'top')).toBe(1)
    }
  })
})
