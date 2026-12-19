import { describe, expect, it } from 'vitest'
import { mayFallAsleep } from '../../src/shared/browser/tabSleep'

const MIN = 60_000
describe('mayFallAsleep', () => {
  it('a tab not shown for longer than the set minutes falls asleep', () => {
    expect(mayFallAsleep({ seen: 0 }, 11 * MIN, 10)).toBe(true)
    expect(mayFallAsleep({ seen: 0 }, 9 * MIN, 10)).toBe(false)
  })
  it('a tab playing media never does — a pause between tracks included (no sound at that moment)', () => {
    expect(mayFallAsleep({ seen: 0, playing: true }, 600 * MIN, 10)).toBe(false)
  })
  it('a tab that played lately counts its rest from the sound, not from when it was shown', () => {
    expect(mayFallAsleep({ seen: 0, heardAt: 5 * MIN }, 11 * MIN, 10)).toBe(false)
    expect(mayFallAsleep({ seen: 0, heardAt: 5 * MIN }, 16 * MIN, 10)).toBe(true)
  })
  it('sleeping off in the settings (0) — never', () => {
    expect(mayFallAsleep({ seen: 0 }, 600 * MIN, 0)).toBe(false)
  })
})
