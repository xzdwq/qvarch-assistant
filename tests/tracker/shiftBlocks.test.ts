import { describe, expect, it } from 'vitest'
import { isFixedTime, lanesOf, laneWord, shiftBlocks } from '../../src/shared/tracker/shiftBlocks'
import type { Entry } from '../../src/shared/types'

const D = new Date(2026, 11, 21).getTime()
const at = (h: number, m = 0) => D + (h * 60 + m) * 60_000
const DAY: [number, number] = [D, D + 24 * 3_600_000]
const block = (id: string, from: number, to: number, more: Partial<Entry> = {}): Entry => ({ id, start: at(from), end: at(to), kind: 'task', label: id, source: 'manual', ...more })
const moved = (r: ReturnType<typeof shiftBlocks>) => {
  if ('error' in r) throw new Error(r.error)
  return Object.fromEntries(r.moved.map((e) => [e.id, [(e.start - D) / 3_600_000, (e.end - D) / 3_600_000, e.lane]]))
}

describe('shiftBlocks', () => {
  const day = [block('a', 9, 10), block('b', 10, 11), block('c', 11, 12), block('p', 10, 12, { lane: 1 })]

  it('every block from a time on, on every lane, keeping its lane', () => {
    expect(moved(shiftBlocks(day, { from: at(10) }, 60, DAY))).toEqual({ b: [11, 12, 0], c: [12, 13, 0], p: [11, 13, 1] })
  })
  it('only one lane: the parallel one moves, the main one stays', () => {
    expect(moved(shiftBlocks(day, { from: at(10), lane: 1 }, 30, DAY))).toEqual({ p: [10.5, 12.5, 1] })
  })
  it('the saving order never steps a moved block on another one yet to move', () => {
    const r = shiftBlocks(day, { from: at(9), lane: 0 }, 60, DAY)
    expect('moved' in r && r.moved.map((e) => e.id)).toEqual(['c', 'b', 'a'])
    const back = shiftBlocks(day, { from: at(9), lane: 0 }, -60, DAY)
    expect('moved' in back && back.moved.map((e) => e.id)).toEqual(['a', 'b', 'c'])
  })
  it('a moved block running into one not moved on its lane — nothing moves, the reason is said', () => {
    const r = shiftBlocks(day, { ids: ['a'] }, 30, DAY)
    expect('error' in r && r.error).toContain('«b»')
  })
  it('a block on another lane is no obstacle', () => {
    expect(moved(shiftBlocks([block('a', 9, 10), block('x', 10, 11, { lane: 1 })], { ids: ['a'] }, 60, DAY))).toEqual({ a: [10, 11, 0] })
  })
  it('Outlook meetings, calls and a recording keep their time: skipped by «from», refused by ids', () => {
    const list = [block('m', 13, 14, { outlook: { id: 'o', sig: 's' }, source: 'outlook' }), block('call', 15, 16, { source: 'detected' }), block('w', 16, 17)]
    expect(moved(shiftBlocks(list, { from: at(16) }, 30, DAY))).toEqual({ w: [16.5, 17.5, 0] })
    expect(shiftBlocks(list, { ids: ['m'] }, 30, DAY)).toHaveProperty('error')
    const into = shiftBlocks([block('t', 12, 13), list[0]], { from: at(12) }, 30, DAY)
    expect('error' in into && into.error).toContain('«m»')
  })
  it('out of the day, nothing to move, a zero shift, unknown ids — an error', () => {
    expect(shiftBlocks([block('late', 23, 24)], { from: at(0) }, 30, DAY)).toHaveProperty('error')
    expect(shiftBlocks(day, { from: at(20) }, 30, DAY)).toHaveProperty('error')
    expect(shiftBlocks(day, { from: at(9) }, 0, DAY)).toHaveProperty('error')
    expect(shiftBlocks(day, { ids: ['nope'] }, 30, DAY)).toHaveProperty('error')
  })
  it('lanes as the timeline lays them out; a lane in words', () => {
    // (a block stored on lane 0 overlapping another is shown on the next lane)
    expect(lanesOf([block('a', 9, 11), block('b', 10, 12)]).get('b')).toBe(1)
    expect(laneWord(0)).toBe('')
    expect(laneWord(2)).toContain('2')
    expect(isFixedTime({ source: 'manual', recording: true })).toBe(true)
    expect(isFixedTime({ source: 'ai' })).toBe(false)
  })
})
