import { describe, expect, it } from 'vitest'
import { SHOT_PAGE } from '../../src/shared/browser/shot/shotPage'
import { addressLines, planShot, SHOT_MAX_AREA, SHOT_MAX_SIDE, shotFileName } from '../../src/shared/browser/shot/shotPlan'

/** The pieces cover the picture with no gap, each edge on a whole px. */
function checkPieces(plan: ReturnType<typeof planShot>): number {
  let y = 0
  for (const p of plan.pieces) {
    expect(p.y).toBe(y)
    expect(Math.abs(p.y * plan.scale - Math.round(p.y * plan.scale))).toBeLessThan(1e-6)
    expect(p.h * plan.scale).toBeLessThanOrEqual(8000 + 1e-6)
    y += p.h
  }
  return y
}

describe('a page\'s picture: how it is taken', () => {
  it('a short page — one piece at the screen\'s density', () => {
    expect(planShot({ w: 1200, h: 900 }, 1.5)).toEqual({ scale: 1.5, width: 1200, pieces: [{ y: 0, h: 900 }], cut: false })
  })
  it.each([1, 1.25, 1.5, 1.75, 2, 2.625, 3])('a long page at density %d — in pieces, whole', (density) => {
    const plan = planShot({ w: 400, h: 10_000 }, density)
    expect(plan).toMatchObject({ scale: density, cut: false })
    expect(plan.pieces.length).toBeGreaterThan(1)
    expect(checkPieces(plan)).toBe(10_000)
  })
  it('too big for a picture at this density — made smaller, still whole', () => {
    const plan = planShot({ w: 1000, h: 25_000 }, 2)
    expect(plan.scale).toBeLessThan(2)
    expect(plan.cut).toBe(false)
    expect(checkPieces(plan)).toBe(25_000)
  })
  it('an endless page — cut within the limits', () => {
    const plan = planShot({ w: 1900, h: 400_000 }, 1.5)
    const h = checkPieces(plan)
    expect(plan.cut).toBe(true)
    expect(h * plan.scale).toBeLessThanOrEqual(SHOT_MAX_SIDE)
    expect(h * plan.width * plan.scale ** 2).toBeLessThanOrEqual(SHOT_MAX_AREA)
  })
})

describe('a page\'s picture: the address and the name', () => {
  it('the address whole in lines; an endless one cut with «…»', () => {
    expect(addressLines('abcdefg', 3)).toEqual(['abc', 'def', 'g'])
    const long = addressLines('x'.repeat(1000), 10, 4)
    expect(long).toHaveLength(4)
    expect(long[3]).toBe(`${'x'.repeat(9)}…`)
    expect(addressLines('x'.repeat(40), 10, 4)).toEqual(Array(4).fill('x'.repeat(10)))
  })
  it('the file is named by the site and the time, with nothing a file name cannot hold', () => {
    const at = new Date(2030, 0, 2, 3, 4, 5)
    expect(shotFileName({ url: 'http://localhost:8080/a?b=1', title: 'T' }, at)).toBe('localhost 8080 2030-01-02 03-04-05.png')
    expect(shotFileName({ url: 'file:///c:/a.html', title: 'A / B' }, at)).toBe('A B 2030-01-02 03-04-05.png')
  })
  it('the page\'s scripts are valid', () => {
    for (const code of Object.values(SHOT_PAGE)) expect(() => new Function(`return ${code}`)).not.toThrow()
  })
})
