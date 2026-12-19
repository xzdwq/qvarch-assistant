import { describe, expect, it } from 'vitest'
import { flushStart } from '../../src/shared/tracker/timelineRanges'

const M = 60_000
const at = (a: number, b: number) => ({ start: a * M, end: b * M })

describe('a dragged block kept flush with its lane', () => {
  const lane = [at(60, 90)]
  it('a shallow overlap on the right — flush before the block', () => {
    expect(flushStart(25 * M, 40 * M, lane, 10 * M)).toBe(20 * M)
  })
  it('a shallow overlap on the left — flush after the block', () => {
    expect(flushStart(85 * M, 20 * M, lane, 10 * M)).toBe(90 * M)
  })
  it('a deep overlap — left as it is (it takes another lane)', () => {
    expect(flushStart(40 * M, 40 * M, lane, 10 * M)).toBe(40 * M)
  })
  it('no overlap — left as it is', () => {
    expect(flushStart(0, 30 * M, lane, 10 * M)).toBe(0)
  })
  it('no room between two blocks — left as it is', () => {
    const two = [at(0, 30), at(50, 80)]
    expect(flushStart(25 * M, 30 * M, two, 10 * M)).toBe(25 * M)
  })
  it('exactly the room between two blocks — flush with both', () => {
    const two = [at(0, 30), at(50, 80)]
    expect(flushStart(25 * M, 20 * M, two, 10 * M)).toBe(30 * M)
  })
})
