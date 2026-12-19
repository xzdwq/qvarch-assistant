import { describe, expect, it } from 'vitest'
import { MIN_PIECE_MS, freeSlots, placeBlock } from '../../src/shared/tracker/freeSlots'

const at = (h: number, m = 0, d = 19) => new Date(2026, 11, d, h, m).getTime()
const e = (h1: number, m1: number, h2: number, m2: number) => ({ start: at(h1, m1), end: at(h2, m2) })

describe('freeSlots', () => {
  it('an empty day — one piece', () => {
    expect(freeSlots([], at(9), at(12))).toEqual([{ start: at(9), end: at(12) }])
  })
  it('one block across — two pieces', () => {
    expect(freeSlots([e(10, 0, 11, 0)], at(9), at(12))).toEqual([
      { start: at(9), end: at(10) },
      { start: at(11), end: at(12) },
    ])
  })
  it('overlapping and unsorted blocks merged', () => {
    expect(freeSlots([e(10, 30, 11, 30), e(10, 0, 11, 0), e(8, 0, 9, 30)], at(9), at(12))).toEqual([
      { start: at(9, 30), end: at(10) },
      { start: at(11, 30), end: at(12) },
    ])
  })
  it('pieces shorter than 5 min dropped', () => {
    expect(MIN_PIECE_MS).toBe(5 * 60_000)
    expect(freeSlots([e(9, 3, 11, 58)], at(9), at(12))).toEqual([])
    expect(freeSlots([e(9, 5, 12, 0)], at(9), at(12))).toEqual([{ start: at(9), end: at(9, 5) }])
  })
  it('touching edges are not overlaps', () => {
    expect(freeSlots([e(8, 0, 9, 0), e(12, 0, 13, 0)], at(9), at(12))).toEqual([{ start: at(9), end: at(12) }])
  })
})

describe('placeBlock', () => {
  it('a free interval — itself', () => {
    expect(placeBlock([], at(9), at(10))).toEqual({ pieces: [{ start: at(9), end: at(10) }] })
  })
  it('around the busy blocks', () => {
    expect(placeBlock([e(9, 30, 9, 45)], at(9), at(10))).toEqual({ pieces: [{ start: at(9), end: at(9, 30) }, { start: at(9, 45), end: at(10) }] })
  })
  it('all of it busy — an error with the busy blocks', () => {
    const r = placeBlock([e(8, 0, 10, 30)], at(9), at(10))
    expect(r).toEqual({ error: expect.stringContaining('Время занято') })
    expect('error' in r && r.error).toContain('08:00–10:30')
  })
  it('end before start — an error', () => {
    expect(placeBlock([], at(10), at(9))).toHaveProperty('error')
    expect(placeBlock([], at(10), at(10))).toHaveProperty('error')
  })
  it('across midnight — an error', () => {
    expect(placeBlock([], at(23), at(1, 0, 20))).toEqual({ error: 'Плашка в пределах одного дня' })
  })
  it('ending at midnight exactly — one day', () => {
    expect(placeBlock([], at(23), at(0, 0, 20))).toEqual({ pieces: [{ start: at(23), end: at(0, 0, 20) }] })
  })
})
