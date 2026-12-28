import { describe, expect, it } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { dayKey, dayNum } from '../../src/shared/tracker/calendarDays'
import { meetingDots, monthAt, MonthScroll, monthWeek, shiftMonth, weekDays, weekOf, WEEKS_SHOWN } from '../../src/shared/tracker/monthScroll'

const ev = (kind: string, extra: Partial<Entry> = {}): Entry => ({ id: kind, start: 0, end: 1, kind, label: '', source: 'manual', ...extra })

describe('the month calendar strip', () => {
  it('weeks start on Monday and hold their days', () => {
    const w = weekOf(dayNum('2026-12-28'))
    expect(weekDays(w).map(dayKey)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weekOf(dayNum('2026-12-27'))).toBe(w - 1)
    expect(weekOf(dayNum('2027-01-03'))).toBe(w)
  })
  it('every month opened by its first week is named as itself and shown whole', () => {
    for (let m = '2023-12'; m < '2029-02'; m = shiftMonth(m, 1)) {
      const top = monthWeek(m)
      expect(monthAt(top)).toBe(m)
      expect(weekDays(top + WEEKS_SHOWN - 1)[6]).toBeGreaterThanOrEqual(dayNum(`${shiftMonth(m, 1)}-01`) - 1)
    }
  })
  it('months go over the year both ways', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-03', -15)).toBe('2024-12')
  })
  it('marks meetings only, three at most', () => {
    expect(meetingDots([])).toBe(0)
    expect(meetingDots([ev('task'), ev('call'), ev('meeting')])).toBe(1)
    expect(meetingDots([ev('task', { outlook: { id: 'a', sig: '' } }), ev('meeting')])).toBe(2)
    expect(meetingDots(Array.from({ length: 5 }, () => ev('meeting')))).toBe(3)
  })
})

describe('the strip scroll', () => {
  const run = (s: MonthScroll) => {
    for (let i = 0; i < 500 && s.moving; i++) s.step(16)
  }
  it('glides and stops on a whole week', () => {
    const s = new MonthScroll(100, 40)
    s.by(1.6)
    s.step(16)
    expect(s.top).toBeGreaterThan(100)
    expect(s.top).toBeLessThan(101.6)
    s.settle()
    run(s)
    expect(s.top).toBe(102)
  })
  it('turned back mid-way still stops on a whole week', () => {
    const s = new MonthScroll(100, 40)
    s.by(4)
    s.step(30)
    s.by(-2)
    s.settle()
    run(s)
    expect(Number.isInteger(s.top)).toBe(true)
  })
  it('a far jump does not run through all the weeks between', () => {
    const s = new MonthScroll(100, 40)
    s.goTo(3000)
    expect(s.top).toBe(2988)
    run(s)
    expect(s.top).toBe(3000)
  })
})
