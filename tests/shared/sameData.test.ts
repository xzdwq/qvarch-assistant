import { describe, expect, it } from 'vitest'
import { sameData } from '../../src/shared/sameData'

describe('sameData', () => {
  it('compares primitives and arrays of plain objects by value', () => {
    expect(sameData(1, 1)).toBe(true)
    expect(sameData('a', 'b')).toBe(false)
    expect(sameData([{ room: 'r', from: 1, to: 2 }], [{ room: 'r', from: 1, to: 2 }])).toBe(true)
    expect(sameData([{ room: 'r', from: 1, to: 2 }], [{ room: 'r', from: 1, to: 3 }])).toBe(false)
    expect(sameData([1], [1, 2])).toBe(false)
  })
  it('compares Maps by their entries, nested values too', () => {
    expect(sameData(new Map([[1, { agent: 'a' }]]), new Map([[1, { agent: 'a' }]]))).toBe(true)
    expect(sameData(new Map([[1, { agent: 'a' }]]), new Map([[1, { agent: 'b' }]]))).toBe(false)
    expect(sameData(new Map([['x', 1]]), new Map([['y', 1]]))).toBe(false)
    expect(sameData(new Map(), [])).toBe(false)
  })
  it('tells a missing key from one set to undefined', () => {
    expect(sameData({ a: undefined }, { b: undefined })).toBe(false)
    expect(sameData({ a: 1 }, { a: 1, b: 2 })).toBe(false)
  })
})
