import { describe, expect, it } from 'vitest'
import { clampPanelWidth, isPanelKey, PANEL_WIDTH } from '../../src/shared/agent/panel'

describe('agent panel: its width', () => {
  it('is never narrower than its least', () => {
    expect(clampPanelWidth(100, 2000)).toBe(PANEL_WIDTH.min)
  })
  it('is never wider than its most', () => {
    expect(clampPanelWidth(5000, 4000)).toBe(PANEL_WIDTH.max)
  })
  it('leaves the sections room in a narrow window (but keeps its least)', () => {
    expect(clampPanelWidth(700, 900)).toBe(900 - 240)
    expect(clampPanelWidth(700, 400)).toBe(PANEL_WIDTH.min)
  })
  it('keeps a width that fits', () => {
    expect(clampPanelWidth(500, 2000)).toBe(500)
  })
})

describe('agent panel: its key', () => {
  const k = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, code: 'KeyJ' }
  it('Ctrl+J, whatever the layout (by the key, not the letter)', () => {
    expect(isPanelKey(k)).toBe(true)
    expect(isPanelKey({ ...k, ctrlKey: false, metaKey: true })).toBe(true)
  })
  it('not with Alt / Shift, not another key', () => {
    expect(isPanelKey({ ...k, altKey: true })).toBe(false)
    expect(isPanelKey({ ...k, shiftKey: true })).toBe(false)
    expect(isPanelKey({ ...k, code: 'KeyK' })).toBe(false)
  })
})
