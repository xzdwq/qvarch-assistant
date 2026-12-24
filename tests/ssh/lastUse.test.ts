import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanLastUse, lastUseHint, lastUseText, type LastUse } from '../../src/shared/ssh/lastUse'
import { WorkLog } from '../../src/main/ssh/workLog'

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime()

describe('when a session was last worked on, in a list', () => {
  const now = at(2026, 12, 24, 15, 0)
  it('today — the time, yesterday — with the word, earlier — the date, another year — with it', () => {
    expect(lastUseText({ from: at(2026, 12, 24, 9, 0), to: at(2026, 12, 24, 14, 20) }, now)).toBe('14:20')
    expect(lastUseText({ from: at(2026, 12, 23, 18, 5) }, now)).toBe('вчера 18:05')
    expect(lastUseText({ from: at(2026, 12, 12, 10, 0) }, now)).toBe('12 дек')
    expect(lastUseText({ from: at(2025, 12, 12, 10, 0) }, now)).toBe('12 дек 2025')
  })
  it('the day is the calendar\'s: past midnight today becomes yesterday, also over the new year', () => {
    const u = { from: at(2026, 12, 31, 23, 0), to: at(2026, 12, 31, 23, 59) }
    expect(lastUseText(u, at(2026, 12, 31, 23, 59))).toBe('23:59')
    expect(lastUseText(u, at(2027, 1, 1, 0, 1))).toBe('вчера 23:59')
    expect(lastUseText(u, at(2027, 1, 2, 0, 1))).toBe('31 дек 2026')
  })
  it('the hint: the start and the end; no end known — only the start; now — active', () => {
    const u = { from: at(2026, 12, 24, 9, 0), to: at(2026, 12, 24, 14, 20) }
    expect(lastUseHint(u)).toMatch(/^Подключение: .*9:00.*\nОкончание: .*14:20/)
    expect(lastUseHint({ from: u.from })).not.toContain('Окончание')
    expect(lastUseHint(u, true)).toContain('Сейчас активна')
  })
  it('from the disk: anything that is not a time — none', () => {
    expect([undefined, null, {}, { from: 'x' }, { to: 5 }].map(cleanLastUse)).toEqual(Array(5).fill(undefined))
    expect(cleanLastUse({ from: 1, to: 'x' })).toEqual({ from: 1 })
    expect(cleanLastUse({ from: 1, to: 2 })).toEqual({ from: 1, to: 2 })
  })
})

describe('the work on a server', () => {
  let uses: Record<string, LastUse>
  let log: WorkLog
  beforeEach(() => {
    vi.useFakeTimers({ now: 1000 })
    uses = {}
    log = new WorkLog({ lastUse: (id) => uses[id], keepLastUse: (id, u) => void (uses[id] = u) }, () => undefined)
  })
  afterEach(() => vi.useRealTimers())

  it('ends when the last thing closed, not when the idle connection is closed later', () => {
    log.signedIn('s')
    log.opened('s')
    log.opened('s')
    vi.setSystemTime(5000)
    log.closed('s')
    expect(log.active('s')).toBe(true)
    vi.setSystemTime(9000)
    log.closed('s')
    vi.advanceTimersByTime(10_000)
    expect([uses.s, log.active('s')]).toEqual([{ from: 1000, to: 9000 }, false])
    vi.advanceTimersByTime(600_000)
    log.over('s')
    expect(uses.s).toEqual({ from: 1000, to: 9000 })
  })
  it('a short pause between two things is not the end; quitting in it keeps the time of the last one', () => {
    log.signedIn('s')
    log.opened('s')
    log.closed('s')
    vi.advanceTimersByTime(1000)
    log.opened('s')
    vi.advanceTimersByTime(60_000)
    expect([log.active('s'), uses.s.to]).toEqual([true, undefined])
    const closedAt = Date.now()
    log.closed('s')
    vi.advanceTimersByTime(1000)
    log.over('s')
    expect(uses.s).toEqual({ from: 1000, to: closedAt })
  })
  it('work begun again on a connection that stayed is a new one', () => {
    uses.s = { from: 1, to: 2 }
    log.opened('s')
    expect(uses.s).toEqual({ from: 1000 })
  })
})
