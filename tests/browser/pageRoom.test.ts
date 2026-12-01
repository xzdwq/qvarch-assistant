import { describe, expect, it } from 'vitest'
import { clearOf } from '../../src/shared/browser/pageRoom'

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

describe("a page's box clear of the window's floating panels", () => {
  const page = box(0, 100, 1000, 600)
  it('nothing over it — the page as it is', () => {
    expect(clearOf(page, [])).toEqual(page)
  })
  it('a panel along the bottom over its lower part — the page ends at its top', () => {
    expect(clearOf(page, [box(0, 500, 1000, 300)])).toEqual(box(0, 100, 1000, 400))
  })
  it('a panel wider than the page (the window wide, the page in a split pane) — the same', () => {
    expect(clearOf(box(500, 100, 500, 600), [box(0, 450, 1400, 300)])).toEqual(box(500, 100, 500, 350))
  })
  it('a panel beside it or below it — nothing taken', () => {
    expect(clearOf(page, [box(0, 700, 1000, 100)])).toEqual(page)
    expect(clearOf(page, [box(1000, 100, 200, 600)])).toEqual(page)
  })
  it('a panel down a side — the larger side kept', () => {
    expect(clearOf(page, [box(800, 0, 300, 900)])).toEqual(box(0, 100, 800, 600))
  })
  it('covered whole — nothing left of it', () => {
    expect(clearOf(page, [box(0, 0, 1200, 900)]).h).toBe(0)
  })
  it('a panel not shown (no size) — nothing taken', () => {
    expect(clearOf(page, [box(0, 500, 0, 0)])).toEqual(page)
  })
  it('two panels — each cut in turn', () => {
    expect(clearOf(page, [box(0, 600, 1000, 200), box(900, 0, 100, 900)])).toEqual(box(0, 100, 900, 500))
  })
})
