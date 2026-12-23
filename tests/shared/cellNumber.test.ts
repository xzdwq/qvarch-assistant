import { describe, expect, it } from 'vitest'
import { cellNumber } from '../../src/shared/notebook/cellNumber'
import { CURRENCIES } from '../../src/shared/notebook/currencies'

describe('a cell as a number (the notebook’s one reading)', () => {
  it('as numbers are written by hand: thousands, both fraction marks, signs', () => {
    const cases: Array<[string, number]> = [
      ['20', 20],
      ['1 234,5', 1234.5],
      ['1 234 567', 1234567],
      ['1,234.50', 1234.5],
      ['1.234,50', 1234.5],
      ["1'234", 1234],
      ['1’234,5', 1234.5],
      [',5', 0.5],
      ['-12', -12],
      ['−12', -12],
      ['+7', 7],
      ['0,25', 0.25],
    ]
    for (const [s, v] of cases) expect(cellNumber(s), s).toBe(v)
  })
  it('with a currency’s sign or code before or after, a percent', () => {
    const cases: Array<[string, number]> = [
      ['33¥', 33],
      ['21€', 21],
      ['₽ 200', 200],
      ['$5', 5],
      ['-$5', -5],
      ['1 500 ₸', 1500],
      ['100 USD', 100],
      ['usd 100', 100],
      ['200 руб.', 200],
      ['15%', 15],
      ['12,5 %', 12.5],
      ['zł 30', 30],
      ['HK$ 12', 12],
    ]
    for (const [s, v] of cases) expect(cellNumber(s), s).toBe(v)
  })
  it('every currency of the list is read on either side', () => {
    for (const c of CURRENCIES) {
      expect(cellNumber(`12${c.sign}`), `12${c.sign}`).toBe(12)
      expect(cellNumber(`${c.sign} 12`), `${c.sign} 12`).toBe(12)
      expect(cellNumber(`12 ${c.code}`), `12 ${c.code}`).toBe(12)
    }
  })
  it('anything else is not a number (skipped, never an error)', () => {
    for (const s of ['', 'abc', '12 шт', '1-2', '10 5', '1e5x', '—', '1,2,3a', '2026-01-05', '23.12.2026', '$', '%', '$5$5', '--5', '-$-5', 'v1.2']) expect(cellNumber(s), s).toBeUndefined()
  })
})
