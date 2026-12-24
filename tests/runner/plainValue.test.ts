import { describe, expect, it } from 'vitest'
import { plain } from '../../src/main/runner/sandbox'

describe('a value given back by the code, kept as JSON', () => {
  it('a BigInt — its digits as text at any depth, alone and in a list of them', () => {
    expect(plain(12345678901234567890n)).toBe('12345678901234567890')
    expect(plain({ a: [1, { id: 9007199254740993n }] })).toEqual({ a: [1, { id: '9007199254740993' }] })
    expect(plain(new BigInt64Array([1n, -2n]))).toEqual(['1', '-2'])
  })
  it('a value inside itself — «[Circular]»; the same one twice — kept twice', () => {
    const o: Record<string, unknown> = { n: 1 }
    o.self = o
    expect(plain(o)).toEqual({ n: 1, self: '[Circular]' })
    const same = { x: 1 }
    expect(plain({ a: same, b: [same] })).toEqual({ a: { x: 1 }, b: [{ x: 1 }] })
  })
  it('what worked stays the same: a date, a map, bytes, undefined, a function as text', () => {
    const v = { at: new Date(0), m: new Map([['a', 1]]), s: new Set([1]), b: new Uint8Array([1, 2]), u: undefined, n: null, t: 'x' }
    expect(plain(v)).toEqual(v)
    expect('u' in (plain(v) as object)).toBe(true)
    expect(plain({ f: function go() {} })).toEqual({ f: '[function go]' })
  })
  it('whatever it was, it is saved: JSON takes it', () => {
    const o: Record<string, unknown> = { big: 1n, list: [new BigUint64Array([5n])] }
    o.list = [o, o.list]
    expect(() => JSON.stringify(plain(o))).not.toThrow()
  })
})
