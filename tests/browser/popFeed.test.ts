import { describe, expect, it } from 'vitest'
import { PopFeed } from '../../src/shared/popFeed'
import type { PopFrame } from '../../src/shared/popLayer'

const css = { links: ['file:///app/index.css'], inline: ['.x{}'] }
const frame = (seq: number, withCss = false): PopFrame => ({ seq, box: { x: 0, y: 0, w: 10, h: 10 }, win: { w: 100, h: 100 }, html: `<i>${seq}</i>`, root: { html: [], body: [] }, scrolls: [], ...(withCss ? { css } : {}) })

describe("what goes to the layer's page", () => {
  it('made ready before any popover: the styles on load, no frame', () => {
    const f = new PopFeed()
    expect(f.prepare(css)).toBeUndefined()
    expect(f.pageLoaded()).toEqual({ css, frame: undefined })
    // (the page has them: the first frame comes without)
    expect(f.next(frame(1))?.css).toBeUndefined()
  })
  it('made ready once loaded: the styles sent at once, frames come without them', () => {
    const f = new PopFeed()
    f.pageLoaded()
    expect(f.prepare(css)).toEqual(css)
    expect(f.next(frame(1))?.css).toBeUndefined()
  })
  it('frames before the page loads: the styles of an earlier frame first, then the last frame', () => {
    const f = new PopFeed()
    expect(f.next(frame(1, true))).toBeUndefined()
    expect(f.next(frame(2))).toBeUndefined()
    expect(f.next(frame(3))).toBeUndefined()
    const sent = f.pageLoaded()
    expect(sent.css).toEqual(css)
    expect(sent.frame?.seq).toBe(3)
  })
  it('loaded with no styles known: the first frame carries them, then frames as they are', () => {
    const f = new PopFeed()
    f.pageLoaded()
    expect(f.next(frame(1, true))?.css).toEqual(css)
    expect(f.next(frame(2))?.css).toBeUndefined()
  })
  it('the page loaded again: the styles given anew', () => {
    const f = new PopFeed()
    f.next(frame(1, true))
    f.pageLoaded()
    f.next(frame(2))
    expect(f.pageLoaded().css).toEqual(css)
  })
  it('hidden: no frame to send on load (the styles still)', () => {
    const f = new PopFeed()
    f.next(frame(1, true))
    f.clear()
    expect(f.pageLoaded()).toEqual({ css, frame: undefined })
  })
  it('new styles from the window: they go as sent', () => {
    const f = new PopFeed()
    f.next(frame(1, true))
    f.pageLoaded()
    const next = { links: ['file:///app/other.css'], inline: [] }
    expect(f.next({ ...frame(2), css: next })?.css).toEqual(next)
  })
})
