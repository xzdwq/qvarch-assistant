import { describe, expect, it } from 'vitest'
import { mapOffset, minimapLineKind, sliderOf, textRuns, viewTopForSlider, type MinimapGeometry } from '../../src/shared/notebook/minimap'

const geo = (over: Partial<MinimapGeometry>): MinimapGeometry => ({ docH: 2000, viewH: 600, viewTop: 0, mapH: 600, scale: 0.1, ...over })

describe('a document that fits in the map', () => {
  it('is not scrolled; the slider is the view scaled', () => {
    const g = geo({ viewTop: 500 })
    expect(mapOffset(g)).toBe(0)
    expect(sliderOf(g)).toEqual({ top: 50, height: 60 })
  })
  it('the title in sight: the slider starts above the map', () => {
    expect(sliderOf(geo({ viewTop: -100 })).top).toBe(-10)
  })
  it('a slider moved there gives back the view’s top', () => {
    expect(viewTopForSlider(50, geo({}))).toBe(500)
  })
})

describe('a document taller than the map', () => {
  const tall = (viewTop: number) => geo({ docH: 20000, viewTop })
  it('scrolls with the view: none at the top, all of its excess at the bottom', () => {
    expect(mapOffset(tall(0))).toBe(0)
    expect(mapOffset(tall(20000 - 600))).toBe(2000 - 600)
    expect(mapOffset(tall(-50))).toBe(0)
  })
  it('the slider goes through the whole map: at its top, at its bottom', () => {
    expect(sliderOf(tall(0)).top).toBe(0)
    expect(sliderOf(tall(19400)).top).toBeCloseTo(600 - 60)
  })
  it('slider → view → slider is the same place', () => {
    for (const top of [0, 100, 270, 540]) {
      const viewTop = viewTopForSlider(top, tall(0))
      expect(sliderOf(tall(viewTop)).top).toBeCloseTo(top)
    }
  })
  it('a slider dragged past the map’s ends stops at the document’s ends', () => {
    expect(viewTopForSlider(-40, tall(0))).toBe(0)
    expect(viewTopForSlider(900, tall(0))).toBe(19400)
  })
})

describe('a line’s words as runs', () => {
  it('words and the blanks between them; an empty line is one row', () => {
    expect(textRuns('ab  cde', 80)).toEqual({ runs: [{ row: 0, col: 0, len: 2 }, { row: 0, col: 4, len: 3 }], rows: 1 })
    expect(textRuns('', 80)).toEqual({ runs: [], rows: 1 })
  })
  it('a tab is four columns', () => {
    expect(textRuns('\tx', 80).runs).toEqual([{ row: 0, col: 4, len: 1 }])
  })
  it('a word that does not fit goes to the next row', () => {
    expect(textRuns('aaaa bbbb', 6)).toEqual({ runs: [{ row: 0, col: 0, len: 4 }, { row: 1, col: 0, len: 4 }], rows: 2 })
  })
  it('a word longer than a row is cut over rows', () => {
    expect(textRuns('abcdefghij', 4)).toEqual({ runs: [{ row: 0, col: 0, len: 4 }, { row: 1, col: 0, len: 4 }, { row: 2, col: 0, len: 2 }], rows: 3 })
  })
})

describe('a line’s kind', () => {
  it('a heading, code inside a fence, else text', () => {
    expect(minimapLineKind('## Раздел', false)).toBe('heading')
    expect(minimapLineKind('#tag', false)).toBe('text')
    expect(minimapLineKind('# not a heading here', true)).toBe('code')
    expect(minimapLineKind('plain', false)).toBe('text')
  })
})
