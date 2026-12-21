import { describe, expect, it } from 'vitest'
import { bindBadge, byUpdate, chatSection, chatUpdatedAt, madeStamp } from '../../src/shared/agent/panelList'

const room = (id: string, last?: number, createdAt?: number) => ({ id, ...(last ? { last: { at: last } as never } : {}), ...(createdAt ? { createdAt } : {}) })

describe('agent panel: one list of every chat', () => {
  it('the latest updated first, a chat with no message by when it was made; the pinned on top as pinned', () => {
    const rows = [room('a', 10), room('b', 30), room('c', undefined, 20), room('d', 5)]
    expect(byUpdate(rows, []).map((r) => r.id)).toEqual(['b', 'c', 'a', 'd'])
    expect(byUpdate(rows, ['d', 'a']).map((r) => r.id)).toEqual(['d', 'a', 'b', 'c'])
    expect(chatUpdatedAt(room('x'))).toBe(0)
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
