import { describe, expect, it } from 'vitest'
import { DayMemo } from '../../src/shared/tracker/dayMemo'
import { RevisionGate } from '../../src/shared/tracker/revisionGate'
import { dayKeyTotals, keyTotals, sumTotals } from '../../src/shared/board'
import type { Entry } from '../../src/shared/types'

const e = (id: string, start: number, end: number, key?: string): Entry => ({ id, start, end, kind: 'task', label: 'Работа', source: 'manual', ...(key ? { task: { key } } : {}) }) as Entry

describe('per-day results kept until the day changes', () => {
  it('works a day out once, again after it changed; a live day every time', () => {
    let n = 0
    const memo = new DayMemo((day) => `${day}#${++n}`)
    expect(memo.get('2026-01-01')).toBe('2026-01-01#1')
    expect(memo.get('2026-01-01')).toBe('2026-01-01#1')
    memo.drop('2026-01-01')
    expect(memo.get('2026-01-01')).toBe('2026-01-01#2')
    expect(memo.get('2026-01-02', true)).toBe('2026-01-02#3')
    expect(memo.get('2026-01-02', true)).toBe('2026-01-02#4')
  })
})

describe('a revision taken once', () => {
  it('skips the same revision of the same thing; a reset takes the next again', () => {
    const g = new RevisionGate()
    expect(g.seen('d', 1)).toBe(false)
    expect(g.seen('d', 1)).toBe(true)
    expect(g.seen('d', 2)).toBe(false)
    expect(g.seen('x', 2)).toBe(false)
    g.reset()
    expect(g.seen('x', 2)).toBe(false)
  })
})

describe('task totals by day', () => {
  it('a day counts parallel blocks of a task once; days add up', () => {
    const d1 = { entries: [e('1', 0, 100, 'Q-1'), e('2', 50, 150, 'Q-1'), e('3', 0, 10)] }
    const d2 = { entries: [e('4', 0, 30, 'Q-1')] }
    expect(dayKeyTotals(d1)['Q-1']).toBe(150)
    expect(sumTotals([dayKeyTotals(d1), dayKeyTotals(d2)])).toEqual(keyTotals([d1, d2]))
    expect(keyTotals([d1, d2])['Q-1']).toBe(180)
  })
})
