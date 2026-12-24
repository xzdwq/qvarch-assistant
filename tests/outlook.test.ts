import { describe, expect, it } from 'vitest'
import { applyMeetings, syncMeetings, type OutlookEvent } from '../src/shared/outlook'
import { DEFAULT_KINDS } from '../src/shared/kinds'
import type { DayData, Entry } from '../src/shared/types'

const DAY = '2026-10-12'
const t = (hm: string) => new Date(`${DAY}T${hm}:00`).getTime()
let n = 0
const id = () => `id${++n}`
const day = (entries: Entry[] = []): DayData => ({ day: DAY, calls: [], entries, notes: [] })
const ev = (p: Partial<OutlookEvent>): OutlookEvent => ({
  id: 'ev1',
  subject: 'ABC: Daily',
  start: t('10:15'),
  end: t('10:30'),
  allDay: false,
  cancelled: false,
  showAs: 'busy',
  response: 'accepted',
  online: true,
  attendees: 5,
  ...p,
})

describe('Outlook meetings on the timeline', () => {
  it('a meeting becomes a "Встреча" block and follows Outlook while untouched', () => {
    const d = day()
    expect(applyMeetings(d, [ev({})], DEFAULT_KINDS, id)).toBe(true)
    expect(d.entries).toHaveLength(1)
    expect(d.entries[0]).toMatchObject({ kind: 'meeting', label: 'ABC: Daily', source: 'outlook', start: t('10:15') })
    applyMeetings(d, [ev({ start: t('10:20'), end: t('10:40') })], DEFAULT_KINDS, id)
    expect(d.entries[0]).toMatchObject({ start: t('10:20'), end: t('10:40') })
  })
  it("the user's edit wins over Outlook; a deleted (dismissed) meeting is not brought back", () => {
    const d = day()
    applyMeetings(d, [ev({})], DEFAULT_KINDS, id)
    d.entries[0].label = 'Дейли — обсудили релиз'
    applyMeetings(d, [ev({ start: t('11:00'), end: t('11:15') })], DEFAULT_KINDS, id)
    expect(d.entries[0]).toMatchObject({ label: 'Дейли — обсудили релиз', start: t('10:15') })
    const d2 = day()
    d2.outlookDismissed = ['ev1']
    expect(applyMeetings(d2, [ev({})], DEFAULT_KINDS, id)).toBe(false)
    expect(d2.entries).toHaveLength(0)
  })
  describe('a meeting moved in Outlook (the local one gives it another id)', () => {
    const at = (day: string, hm: string) => new Date(`${day}T${hm}:00`).getTime()
    const NEXT = '2026-10-13'
    const meet = (day: string, hm: string, meeting = 'M') => ev({ id: `${meeting}|${day}T${hm}`, start: at(day, hm), end: at(day, hm) + 30 * 60_000 })
    const days = (): [DayData, DayData] => [day(), { ...day(), day: NEXT }]
    /** What the person gave the block. */
    const own = { task: { key: 'Q-1', summary: 'Задача' }, attrs: { a: 'x' }, remind: { before: 5, fired: true } } as Partial<Entry>
    const sync = (d: DayData[], events: OutlookEvent[]) => syncMeetings(d, events, DEFAULT_KINDS, id, at(DAY, '12:00'))

    it('to another time and to another day: the block goes with its task, attributes and reminder', () => {
      const d = days()
      sync(d, [meet(DAY, '10:00')])
      const block = Object.assign(d[0].entries[0], own)
      expect([...sync(d, [meet(DAY, '15:00')])]).toEqual([DAY])
      expect(d[0].entries).toHaveLength(1)
      // (its reminder is ahead again)
      expect(d[0].entries[0]).toMatchObject({ id: block.id, start: at(DAY, '15:00'), task: own.task, attrs: own.attrs, remind: { before: 5 } })
      expect(d[0].entries[0].remind?.fired).toBeUndefined()
      expect([...sync(d, [meet(NEXT, '09:00')])].sort()).toEqual([DAY, NEXT])
      expect(d[0].entries).toEqual([])
      expect(d[1].entries).toMatchObject([{ id: block.id, start: at(NEXT, '09:00'), task: own.task, attrs: own.attrs }])
      expect(sync(d, [meet(NEXT, '09:00')]).size).toBe(0)
    })
    it('one of a repeated meeting: on its own day — known; one cancelled as another day gets one — not taken for it', () => {
      const d = days()
      sync(d, [meet(DAY, '10:00'), meet(NEXT, '10:00')])
      Object.assign(d[0].entries[0], own)
      sync(d, [meet(DAY, '10:30'), meet(NEXT, '10:00')])
      expect(d[0].entries).toMatchObject([{ start: at(DAY, '10:30'), task: own.task }])
      expect(d[1].entries[0].task).toBeUndefined()
      const e = days()
      sync(e, [meet(DAY, '10:00'), meet(DAY, '16:00')])
      Object.assign(e[0].entries[0], own)
      sync(e, [meet(DAY, '16:00'), meet(NEXT, '10:00')])
      expect(e[1].entries).toHaveLength(1)
      expect(e[1].entries[0].task).toBeUndefined()
    })
    it('two of them moved on one day: not known which is which — new blocks, as before; another meeting is no pair', () => {
      const d = days()
      sync(d, [meet(DAY, '10:00'), meet(DAY, '11:00')])
      Object.assign(d[0].entries[0], own)
      sync(d, [meet(DAY, '14:00'), meet(DAY, '15:00')])
      expect(d[0].entries).toHaveLength(2)
      expect(d[0].entries.some((x) => x.task)).toBe(false)
      const e = days()
      sync(e, [meet(DAY, '10:00')])
      Object.assign(e[0].entries[0], own)
      sync(e, [meet(DAY, '15:00', 'K')])
      expect(e[0].entries).toHaveLength(1)
      expect(e[0].entries[0].task).toBeUndefined()
    })
  })
  it('cancelled / declined / free / all-day meetings are not blocks; a cancelled one goes away', () => {
    const d = day()
    applyMeetings(d, [ev({}), ev({ id: 'x' }), ev({ id: 'f', showAs: 'free' }), ev({ id: 'a', allDay: true })], DEFAULT_KINDS, id)
    expect(d.entries.map((e) => e.outlook?.id)).toEqual(['ev1', 'x'])
    applyMeetings(d, [ev({ cancelled: true }), ev({ id: 'x', response: 'declined' })], DEFAULT_KINDS, id)
    expect(d.entries).toHaveLength(0)
  })
})
