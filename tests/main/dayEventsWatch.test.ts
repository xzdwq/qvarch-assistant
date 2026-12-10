import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DayEventsWatch } from '../../src/main/tracker/dayEventsWatch'
import { withDayEvents, type DayEventsMessage, type EventRef } from '../../src/shared/noteEvents'
import type { Store } from '../../src/main/store'
import type { DayData, Entry } from '../../src/shared/types'

const entry = (id: string, label: string, start = 0): Entry => ({ id, label, start, end: start + 1000, kind: 'task', source: 'manual', lane: 0 }) as Entry

/** A store of a few days: an edit is a change of a day's object and markDirty. */
function fakeStore() {
  const days = new Map<string, DayData>()
  const listeners: ((day: string) => void)[] = []
  const store = {
    peek: (day: string) => days.get(day),
    onDirty: (cb: (day: string) => void) => listeners.push(cb),
  } as unknown as Store
  const edit = (day: string, entries: Entry[]) => {
    days.set(day, { day, entries, calls: [], notes: [] })
    for (const cb of listeners) cb(day)
  }
  return { store, edit }
}

describe('the notebook follows the timeline', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('a made, renamed, moved or deleted event — its day sent once, with its new events', () => {
    const { store, edit } = fakeStore()
    const sent: DayEventsMessage[] = []
    new DayEventsWatch(store, (m) => sent.push(m))
    edit('2026-12-10', [entry('a', 'Созвон')])
    edit('2026-12-10', [entry('a', 'Созвон'), entry('b', 'Новое')])
    vi.runAllTimers()
    expect(sent).toHaveLength(1)
    expect(sent[0].events.map((e) => e.id)).toEqual(['a', 'b'])
    edit('2026-12-10', [entry('a', 'Созвон', 5000)])
    vi.runAllTimers()
    expect(sent).toHaveLength(2)
    expect(sent[1].events).toMatchObject([{ id: 'a', start: 5000 }])
  })
  it('a day edited without its events changing sends nothing', () => {
    const { store, edit } = fakeStore()
    const sent: DayEventsMessage[] = []
    new DayEventsWatch(store, (m) => sent.push(m))
    edit('2026-12-10', [entry('a', 'Созвон')])
    vi.runAllTimers()
    edit('2026-12-10', [entry('a', 'Созвон')])
    vi.runAllTimers()
    expect(sent).toHaveLength(1)
  })
  it('several days changed at once — each sent', () => {
    const { store, edit } = fakeStore()
    const sent: DayEventsMessage[] = []
    new DayEventsWatch(store, (m) => sent.push(m))
    edit('2026-12-10', [entry('a', 'A')])
    edit('2026-12-11', [])
    vi.runAllTimers()
    expect(sent.map((m) => m.day)).toEqual(['2026-12-10', '2026-12-11'])
  })
  it("a day's word replaces only that day's events in the list", () => {
    const ref = (day: string, id: string): EventRef => ({ day, id, label: id, kind: 'task', start: 0, end: 1, outlook: false })
    const list = [ref('2026-12-09', 'x'), ref('2026-12-10', 'a'), ref('2026-12-10', 'b')]
    const next = withDayEvents(list, { day: '2026-12-10', events: [ref('2026-12-10', 'b')] })
    expect(next.map((e) => `${e.day}/${e.id}`)).toEqual(['2026-12-09/x', '2026-12-10/b'])
  })
})
