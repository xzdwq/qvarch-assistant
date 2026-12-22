import { describe, expect, it } from 'vitest'
import { bindBadge, chatSection, chatTimeFor, chatUpdatedAt, dateGroup, madeStamp, sortChats } from '../../src/shared/agent/panelList'

const room = (id: string, last?: number, createdAt?: number, title = id) => ({ id, title, ...(last ? { last: { at: last } as never } : {}), ...(createdAt ? { createdAt } : {}) })

describe('agent panel: one list of every chat', () => {
  it('the latest updated first, a chat with no message by when it was made; the pinned on top as pinned', () => {
    const rows = [room('a', 10), room('b', 30), room('c', undefined, 20), room('d', 5)]
    expect(sortChats(rows, []).map((r) => r.id)).toEqual(['b', 'c', 'a', 'd'])
    expect(sortChats(rows, ['d', 'a']).map((r) => r.id)).toEqual(['d', 'a', 'b', 'c'])
    expect(chatUpdatedAt(room('x'))).toBe(0)
  })
  it('the newest made first; ties and the unknown — by the last update', () => {
    const rows = [room('a', 50, 10), room('b', 5, 30), room('c', 40), room('d', 60)]
    expect(sortChats(rows, [], 'created').map((r) => r.id)).toEqual(['b', 'a', 'd', 'c'])
    expect(sortChats(rows, ['c'], 'created').map((r) => r.id)).toEqual(['c', 'b', 'a', 'd'])
  })
  it('by title: the alphabet, numbers as numbers, case ignored; same titles — the latest updated first', () => {
    const rows = [room('1', 1, 0, 'чат 10'), room('2', 2, 0, 'Чат 9'), room('3', 3, 0, 'архив'), room('4', 9, 0, 'архив')]
    expect(sortChats(rows, [], 'title').map((r) => r.id)).toEqual(['4', '3', '2', '1'])
  })
  it('the time a chat is placed by follows the sort', () => {
    expect(chatTimeFor(room('a', 50, 10), 'created')).toBe(10)
    expect(chatTimeFor(room('a', 50, 10), 'updated')).toBe(50)
    expect(chatTimeFor(room('a', undefined, 10), 'title')).toBe(10)
  })
  it('a chat’s section: a note’s chat (its home, a comment, a shared note) — the notebook; else as kept', () => {
    expect(chatSection({}, true, 'browser')).toBe('notebook')
    expect(chatSection({ doc: 'd' }, false, undefined)).toBe('notebook')
    expect(chatSection({ space: 's' }, false, undefined)).toBe('notebook')
    expect(chatSection({}, false, 'browser')).toBe('browser')
    expect(chatSection({}, false, undefined)).toBeUndefined()
  })
  it('a binding badge: one — its name, several — their count, all in the hint; none — none', () => {
    expect(bindBadge([])).toBeUndefined()
    expect(bindBadge(['План'])).toEqual({ name: 'План', count: 1, hint: 'План' })
    expect(bindBadge(['А', 'Б'])).toEqual({ count: 2, hint: 'А\nБ' })
  })
  it('when a chat was made: date and time always, another year — with it', () => {
    const now = new Date(2026, 11, 21, 15, 0)
    expect(madeStamp(new Date(2026, 11, 21, 9, 5).getTime(), now)).toBe('21.12 09:05')
    expect(madeStamp(new Date(2025, 0, 3, 23, 40).getTime(), now)).toBe('03.01.25 23:40')
  })
})

describe('agent panel: the day groups', () => {
  const at = (...a: [number, number, number, number?]) => new Date(a[0], a[1], a[2], a[3] ?? 12).getTime()
  // Wednesday, 23 Dec 2026 (the week from Monday, the 21st)
  const now = new Date(2026, 11, 23, 15, 0)
  it('today from midnight, and a moment ahead (a clock off) too', () => {
    expect(dateGroup(at(2026, 11, 23, 0), now)).toBe('today')
    expect(dateGroup(at(2026, 11, 24), now)).toBe('today')
  })
  it('yesterday, then this week from Monday, then this month, then earlier', () => {
    expect(dateGroup(at(2026, 11, 22, 23), now)).toBe('yesterday')
    expect(dateGroup(at(2026, 11, 21, 0), now)).toBe('week')
    expect(dateGroup(at(2026, 11, 20, 23), now)).toBe('month')
    expect(dateGroup(at(2026, 11, 1, 0), now)).toBe('month')
    expect(dateGroup(at(2026, 10, 30), now)).toBe('earlier')
  })
  it('a week across two months — this week; Monday — yesterday is Sunday; none known — earlier', () => {
    const fri = new Date(2027, 0, 1, 10)
    expect(dateGroup(at(2026, 11, 28), fri)).toBe('week')
    const mon = new Date(2026, 11, 21, 10)
    expect(dateGroup(at(2026, 11, 20), mon)).toBe('yesterday')
    expect(dateGroup(at(2026, 11, 19), mon)).toBe('month')
    expect(dateGroup(0, now)).toBe('earlier')
  })
})
