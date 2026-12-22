import { describe, expect, it } from 'vitest'
import { pageCornerRadius } from '../../src/shared/browser/pageRoom'

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

describe("a page's corners in a rounded block of the window", () => {
  const block = box(100, 40, 1000, 800)
  it('a page down to the block’s bottom corners (under a toolbar) — rounded as the block inside its line', () => {
    expect(pageCornerRadius(box(101, 120, 998, 719), block, 13)).toBe(13)
  })
  it('one corner is enough: a pane of a split along the bottom right', () => {
    expect(pageCornerRadius(box(600, 120, 499, 719), block, 13)).toBe(13)
  })
  it('in no corner (a pane in the middle, a device frame) — square', () => {
    expect(pageCornerRadius(box(300, 120, 500, 500), block, 13)).toBe(0)
    expect(pageCornerRadius(box(101, 120, 400, 400), block, 13)).toBe(0)
  })
  it('a radius below zero is none', () => {
    expect(pageCornerRadius(box(101, 120, 998, 719), block, -1)).toBe(0)
  })
})
