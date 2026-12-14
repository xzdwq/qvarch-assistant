import { describe, expect, it } from 'vitest'
import { fitInView, POPOVER_MARGIN as M } from '../src/shared/popoverFit'

const view = { width: 1000, height: 600 }

describe('a popover kept inside the window', () => {
  it('inside already — left as it is', () => {
    expect(fitInView({ left: 100, top: 100, width: 200, height: 300 }, view)).toBeUndefined()
    expect(fitInView({ left: M, top: M, width: 200, height: view.height - 2 * M }, view)).toBeUndefined()
  })

  it('a menu at a point low in the window opens over the point', () => {
    const f = fitInView({ left: 300, top: 550, width: 200, height: 240 }, view, { x: 300, y: 550 })
    expect(f).toEqual({ left: 300, top: 310 })
  })

  it('a menu at a point by the right edge opens to its left', () => {
    const f = fitInView({ left: 950, top: 100, width: 200, height: 100 }, view, { x: 950, y: 100 })
    expect(f).toEqual({ left: 750, top: 100 })
  })

  it('no room over the point either — moved up just enough', () => {
    const f = fitInView({ left: 300, top: 200, width: 200, height: 500 }, view, { x: 300, y: 200 })
    expect(f).toEqual({ left: 300, top: view.height - M - 500 })
  })

  it('beside an element (no point) — moved in from the edge it crosses', () => {
    expect(fitInView({ left: -20, top: 580, width: 200, height: 100 }, view)).toEqual({ left: M, top: view.height - M - 100 })
  })

  it('taller than the window — as tall as it, scrolled', () => {
    const f = fitInView({ left: 300, top: 400, width: 200, height: 900 }, view, { x: 300, y: 400 })
    expect(f).toEqual({ left: 300, top: M, maxHeight: view.height - 2 * M })
    // once cut it fits: nothing more to do (no loop of placing)
    expect(fitInView({ left: 300, top: M, width: 200, height: view.height - 2 * M }, view, { x: 300, y: 400 })).toBeUndefined()
  })

  it('wider than the window — at its left margin', () => {
    expect(fitInView({ left: 300, top: 10, width: 2000, height: 100 }, view)?.left).toBe(M)
  })
})
