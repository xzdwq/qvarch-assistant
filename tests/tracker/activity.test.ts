import { describe, expect, it } from 'vitest'
import { ACTIVITY_KEEP_DAYS, ACTIVITY_HOUR_MAX, activityByHour, pulseByHour, type ActivityEvent } from '../../src/shared/tracker/activity'

const at = (h: number, m = 0, d = 19) => new Date(2026, 11, d, h, m).getTime()
const ev = (h: number, m: number, title: string, source: ActivityEvent['source'] = 'site', ref?: string): ActivityEvent => ({ at: at(h, m), source, title, ...(ref ? { ref } : {}) })

describe('activityByHour', () => {
  it('events of two hours laid out by hour, in time order', () => {
    const r = activityByHour([ev(10, 5, 'b', 'note'), ev(9, 30, 'a'), ev(10, 1, 'c', 'terminal')], '2026-12-19')
    expect(r.map((h) => h.hour)).toEqual([9, 10])
    expect(r[1].items.map((i) => i.title)).toEqual(['c', 'b'])
  })
  it('the same in a row — one line with a count', () => {
    const r = activityByHour([ev(9, 1, 'a'), ev(9, 2, 'a'), ev(9, 3, 'b'), ev(9, 4, 'a')], '2026-12-19')
    expect(r[0].items.map((i) => [i.title, i.count])).toEqual([
      ['a', 2],
      ['b', 1],
      ['a', 1],
    ])
  })
  it('more than the limit in an hour — the limit and how many more', () => {
    expect(ACTIVITY_HOUR_MAX).toBe(12)
    const many = Array.from({ length: 15 }, (_, i) => ev(9, i, `t${i}`))
    const r = activityByHour(many, '2026-12-19')
    expect(r[0].items).toHaveLength(12)
    expect(r[0].more).toBe(3)
  })
  it('another day dropped', () => {
    expect(activityByHour([ev(9, 0, 'a', 'site', undefined), { at: at(9, 0, 20), source: 'site', title: 'x' }], '2026-12-19')[0].items).toHaveLength(1)
    expect(activityByHour([{ at: at(9, 0, 20), source: 'site', title: 'x' }], '2026-12-19')).toEqual([])
  })
  it('kept 30 days', () => {
    expect(ACTIVITY_KEEP_DAYS).toBe(30)
  })
})

describe('pulseByHour', () => {
  it('the hours with input', () => {
    expect(
      pulseByHour([
        [9 * 60 + 5, 10, 0, 0],
        [9 * 60 + 50, 0, 300, 1],
        [11 * 60, 0, 0, 0],
        [13 * 60 + 2, 0, 0, 2],
      ]),
    ).toEqual([9, 13])
  })
})
