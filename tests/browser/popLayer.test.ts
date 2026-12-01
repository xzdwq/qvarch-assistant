import { describe, expect, it } from 'vitest'
import { pixelStep, popBox } from '../../src/shared/popLayer'
import { PAGE_KEY_COMMANDS, PAGE_KEY_TAKES_KEYBOARD } from '../../src/shared/browser/constants'

const win = { w: 1000, h: 800 }
const rect = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom })

describe("the layer's box above the pages", () => {
  it('the popovers exactly: fractional edges taken outwards, nothing added around', () => {
    expect(popBox([rect(100.4, 200.6, 300.2, 400.5)], win)).toEqual({ x: 100, y: 200, w: 201, h: 201 })
    expect(popBox([rect(100, 100, 200, 200), rect(150, 180, 260, 240)], win)).toEqual({ x: 100, y: 100, w: 160, h: 140 })
  })
  it('the part inside the window', () => {
    expect(popBox([rect(-50, -50, 2000, 2000)], win)).toEqual({ x: 0, y: 0, w: 1000, h: 800 })
  })
  it("its edges on the window's pixel steps (whole screen px): at 125 % — every 4 px, outwards", () => {
    expect(popBox([rect(126, 142.6, 1033.4, 424.2)], { w: 1200, h: 800 }, 1.25)).toEqual({ x: 124, y: 140, w: 912, h: 288 })
    expect(popBox([rect(126, 142.6, 1033.4, 424.2)], { w: 1200, h: 800 }, 1.5)).toEqual({ x: 126, y: 142, w: 908, h: 284 })
    expect(popBox([rect(126, 142.6, 1033.4, 424.2)], { w: 1200, h: 800 }, 1)).toEqual({ x: 126, y: 142, w: 908, h: 283 })
  })
  it('the step: the least px count whose screen px are whole (none up to 4 — 1)', () => {
    expect([1, 1.25, 1.5, 1.75, 2, 2.5].map(pixelStep)).toEqual([1, 4, 2, 4, 1, 2])
    expect(pixelStep(1.1)).toBe(1)
  })
  it('nothing shown — no layer', () => {
    expect(popBox([], win)).toBeUndefined()
    expect(popBox([rect(10, 10, 10, 50)], win)).toBeUndefined()
    expect(popBox([rect(1200, 900, 1300, 950)], win)).toBeUndefined()
  })
})

describe("a page's keys that move the typing into the window", () => {
  it('every command says whether it does', () => {
    for (const c of PAGE_KEY_COMMANDS) expect(typeof PAGE_KEY_TAKES_KEYBOARD[c]).toBe('boolean')
    expect(PAGE_KEY_TAKES_KEYBOARD.find).toBe(true)
    expect(PAGE_KEY_TAKES_KEYBOARD.focusUrl).toBe(true)
    expect(PAGE_KEY_TAKES_KEYBOARD.closeTab).toBe(false)
  })
})
