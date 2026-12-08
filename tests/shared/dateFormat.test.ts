import { describe, expect, it } from 'vitest'
import { findDates, formatDate, hasTime, isDateFormat, parseDate, parseDateAny, searchFormats, withTime } from '../../src/shared/dateFormat'

describe('date formats', () => {
  it('writes a date by a format', () => {
    expect(formatDate({ day: '2026-12-08' }, 'dd.MM.yyyy')).toBe('08.12.2026')
    expect(formatDate({ day: '2026-12-08' }, 'd MMMM yyyy')).toBe('8 декабря 2026')
    expect(formatDate({ day: '2026-12-08' }, 'dddd, d MMMM yyyy')).toBe('вторник, 8 декабря 2026')
    expect(formatDate({ day: '2026-12-08', time: '09:05' }, 'dd.MM.yy HH:mm')).toBe('08.12.26 09:05')
    expect(formatDate({ day: '2026-01-02' }, 'yyyy-MM-dd')).toBe('2026-01-02')
  })
  it('reads a date back, only a real one', () => {
    expect(parseDate('08.12.2026', 'dd.MM.yyyy')).toEqual({ day: '2026-12-08' })
    expect(parseDate('8 декабря 2026', 'd MMMM yyyy')).toEqual({ day: '2026-12-08' })
    expect(parseDate('31.02.2026', 'dd.MM.yyyy')).toBeUndefined()
    expect(parseDate('08.12.2026 25:00', 'dd.MM.yyyy HH:mm')).toBeUndefined()
    expect(parseDateAny('2026-12-08 10:30', searchFormats(['yyyy-MM-dd', 'dd.MM.yyyy']))).toEqual({ value: { day: '2026-12-08', time: '10:30' }, fmt: 'yyyy-MM-dd HH:mm' })
  })
  it('the time on and off', () => {
    expect(withTime('dd.MM.yyyy', true)).toBe('dd.MM.yyyy HH:mm')
    expect(withTime('dd.MM.yyyy HH:mm', false)).toBe('dd.MM.yyyy')
    expect(hasTime('dd.MM.yyyy HH:mm')).toBe(true)
    expect(hasTime('dd.MM.yyyy')).toBe(false)
  })
  it('a format worth keeping says a day, a month and a year', () => {
    expect(isDateFormat('dd/MM/yyyy')).toBe(true)
    expect(isDateFormat('MMMM yyyy')).toBe(false)
    expect(isDateFormat('hello')).toBe(false)
  })
  it('finds the dates of a line, a date with its time as one', () => {
    const f = searchFormats(['dd.MM.yyyy', 'd MMMM yyyy'])
    const found = findDates('встреча 08.12.2026 10:00, потом 9 декабря 2026 и 1.2.3', f)
    expect(found.map((d) => [d.value, d.fmt])).toEqual([
      [{ day: '2026-12-08', time: '10:00' }, 'dd.MM.yyyy HH:mm'],
      [{ day: '2026-12-09' }, 'd MMMM yyyy'],
    ])
    expect(findDates('a108.12.20261', f)).toEqual([])
  })
})
