import { describe, expect, it } from 'vitest'
import { splicesOf, withLf, type Splice } from '../../src/shared/textSplice'

/** The replaces applied in their order (the last place first). */
const applied = (a: string, ss: Splice[]) => ss.reduce((t, s) => t.slice(0, s.at) + s.ins + t.slice(s.at + s.del), a)
/** A repeatable random source. */
function random(seed: number): (n: number) => number {
  let x = seed
  return (n) => {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff
    return (x >> 8) % n
  }
}
const PIECES = ['слово', 'word', ' ', ' ', '\n', '- ', '😀', '😁', '🎯', '1', '**', 'é']
const textOf = (rnd: (n: number) => number, n: number) => Array.from({ length: n }, () => PIECES[rnd(PIECES.length)]).join('')
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

describe('the replaces between two texts', () => {
  it('random edits: applied in order they give the new text, never overlap, never halve an emoji', () => {
    const rnd = random(7)
    for (let k = 0; k < 600; k++) {
      const a = Array.from(textOf(rnd, rnd(60)))
      const b = [...a]
      for (let e = rnd(6); e > 0; e--) b.splice(rnd(b.length + 1), rnd(5), ...Array.from(textOf(rnd, rnd(4))))
      const [from, to] = [a.join(''), b.join('')]
      const ss = splicesOf(from, to)
      expect(applied(from, ss)).toBe(to)
      for (let i = 0; i < ss.length; i++) {
        if (i) expect(ss[i].at + ss[i].del).toBeLessThan(ss[i - 1].at)
        expect(ss[i].ins).not.toMatch(LONE_SURROGATE)
        expect(from.slice(ss[i].at, ss[i].at + ss[i].del)).not.toMatch(LONE_SURROGATE)
      }
    }
  })
  it('places far apart stay apart: the text between them is not touched', () => {
    const a = 'первая строка\nсередина остаётся\nпоследняя строка'
    const ss = splicesOf(a, 'первая новая строка\nсередина остаётся\nпоследняя')
    expect(ss).toHaveLength(2)
    const mid = [a.indexOf('середина'), a.indexOf('середина') + 'середина остаётся'.length]
    for (const s of ss) expect(s.at + s.del <= mid[0] || s.at >= mid[1]).toBe(true)
  })
  it('two emoji of one first half: replaced whole', () => {
    expect(splicesOf('a😀b', 'a😁b')).toEqual([{ at: 1, del: 2, ins: '😁' }])
  })
  it('a big text written anew: exact, and in a moment', () => {
    const a = textOf(random(1), 20_000)
    const b = textOf(random(99), 20_000)
    const t = performance.now()
    expect(applied(a, splicesOf(a, b))).toBe(b)
    // (without the bound — minutes)
    expect(performance.now() - t).toBeLessThan(5000)
  })
  it('line ends: `\\r\\n` and a lone `\\r` become `\\n`', () => {
    expect(withLf('a\r\nb\rc\nd')).toBe('a\nb\nc\nd')
  })
})
