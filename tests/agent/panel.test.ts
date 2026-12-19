import { describe, expect, it } from 'vitest'
import { clampPanelWidth, PANEL_WIDTH } from '../../src/shared/agent/panel'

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
