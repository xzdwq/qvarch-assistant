import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppContext } from '../../src/main/app/appContext'
import { moveEntry, putEntries, saveEntry } from '../../src/main/tracker/dayEdits'
import { Reminders } from '../../src/main/tracker/reminders'
import { Series } from '../../src/main/tracker/series'
import { Store } from '../../src/main/store'
import { atTime, dayKey, shiftDay } from '../../src/shared/timeline'
import type { Entry } from '../../src/shared/types'
import { testDir } from '../testTemp'

const shown: string[] = []
const at = { dir: '' }
vi.mock('electron', () => ({
  app: { getPath: () => at.dir },
  Notification: class {
    static isSupported = () => true
    constructor(private readonly o: { body: string }) {}
    on(): void {}
    show(): void {
      shown.push(this.o.body)
    }
  },
}))

/** The day's edits on a real store (SQLite in a folder of the test). */
let store: Store
let app: AppContext
const stores: Store[] = []
beforeEach(() => {
  at.dir = testDir('days-')
  stores.push((store = new Store()))
  app = { store, windows: {}, broadcast: () => undefined } as unknown as AppContext
  shown.length = 0
})
afterAll(() => stores.forEach((s) => s.close()))

const DAY = '2031-03-10'
const add = (day: string, from: string, to: string, over: Partial<Entry> = {}) => saveEntry(app, day, { start: atTime(day, from), end: atTime(day, to), kind: 'task', label: 'Блок', source: 'manual', ...over })
const all = () => store.listDays().flatMap((day) => (store.peek(day)?.entries ?? []).map((e) => ({ day, ...e })))

describe('a whole series edited', () => {
  it('longer than the days kept in memory: every block takes the time, the text, the attributes', () => {
    const src = add(DAY, '10:00', '11:00', { attrs: { a: 'x' } })
    const series = new Series(app)
    expect(series.repeat(DAY, src.id, 'day', 20)).toBe(20)
    expect(all().every((e) => e.attrs?.a === 'x')).toBe(true)
    const first = store.day(DAY).entries[0]
    const attrs = { a: 'y' }
    series.save(DAY, { ...first, start: atTime(DAY, '12:00'), end: atTime(DAY, '12:30'), label: 'Новое', kind: 'meeting', attrs })
    expect(all()).toHaveLength(20)
    for (const e of all()) expect(e).toMatchObject({ label: 'Новое', kind: 'meeting', attrs: { a: 'y' }, start: atTime(e.day, '12:00'), end: atTime(e.day, '12:30') })
    // each its own copy
    expect(store.day(DAY).entries[0].attrs).not.toBe(attrs)
    expect(store.day(DAY).entries[0].attrs).not.toBe(store.day(shiftDay(DAY, 1)).entries[0].attrs)
  })

  it('moved past midnight, a deleted one left out, one moved far away found and edited, then the whole deleted', () => {
    const src = add(DAY, '23:00', '23:30')
    const series = new Series(app)
    series.repeat(DAY, src.id, 'day', 10)
    const blocks = all()
    const gone = blocks[3]
    store.day(gone.day).entries = []
    store.markDirty(gone.day)
    const far = blocks[5]
    const farDay = shiftDay(far.day, 40)
    moveEntry(app, far.day, farDay, far.id, atTime(farDay, '23:00'), atTime(farDay, '23:30'))
    const first = store.day(DAY).entries[0]
    series.save(DAY, { ...first, start: first.start + 2 * 3_600_000, end: first.end + 2 * 3_600_000, label: 'Ночью' })
    expect(all()).toHaveLength(9)
    for (const e of all()) expect(e).toMatchObject({ label: 'Ночью', start: atTime(e.day, '01:00'), end: atTime(e.day, '01:30') })
    expect(all().map((e) => e.day)).toContain(shiftDay(farDay, 1))
    const one = all()[0]
    series.remove(one.day, one.id)
    expect(all()).toEqual([])
  })
})

describe('reminders', () => {
  /** Now at 12:00 of a day, the clock moved by the test. */
  const NOW = atTime(DAY, '12:00')
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    return () => vi.useRealTimers()
  })

  it('one shown: an edit of the text does not bring it back; moved to tomorrow it goes off there', () => {
    const e = add(DAY, '12:00', '13:00', { remind: { before: 5 } })
    const r = new Reminders(app)
    r.check()
    r.check()
    expect(shown).toEqual(['Блок'])
    // (the card sends the reminder without its mark)
    saveEntry(app, DAY, { ...e, label: 'Другое', remind: { before: 5 } })
    putEntries(app, DAY, [{ ...store.day(DAY).entries[0], start: atTime(DAY, '11:30') }])
    r.check()
    expect(shown).toHaveLength(1)
    const next = shiftDay(DAY, 1)
    moveEntry(app, DAY, next, e.id, atTime(next, '12:00'), atTime(next, '13:00'))
    r.check()
    expect(shown).toHaveLength(1)
    // the computer slept through midnight
    vi.setSystemTime(atTime(next, '12:10'))
    r.check()
    expect(shown).toEqual(['Блок', 'Другое'])
  })

  it('the days ahead are read once; a day changed or a block deleted — followed', () => {
    const series = new Series(app)
    series.repeat(DAY, add(DAY, '15:00', '16:00', { remind: { before: 0 } }).id, 'day', 30)
    const r = new Reminders(app)
    r.check()
    const peek = vi.spyOn(store, 'peek')
    r.check()
    expect(peek).not.toHaveBeenCalled()
    const tomorrow = shiftDay(DAY, 1)
    store.day(tomorrow).entries = []
    store.markDirty(tomorrow)
    add(DAY, '12:30', '12:40', { label: 'Раньше', remind: { before: 0 } })
    r.check()
    expect(peek.mock.calls.map((c) => c[0]).sort()).toEqual([DAY, tomorrow])
    vi.setSystemTime(atTime(DAY, '12:31'))
    r.check()
    expect(shown).toEqual(['Раньше'])
    vi.setSystemTime(atTime(tomorrow, '15:01'))
    r.check()
    // (today's own, missed by more than half a day, is only marked)
    expect(shown).toEqual(['Раньше'])
    expect(store.day(DAY).entries.every((e) => e.remind?.fired)).toBe(true)
    expect(dayKey(Date.now())).toBe(tomorrow)
  })
})
