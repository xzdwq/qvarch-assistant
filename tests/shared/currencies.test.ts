import { describe, expect, it } from 'vitest'
import { CURRENCIES, searchCurrencies } from '../../src/shared/notebook/currencies'

describe('currencies', () => {
  it('each currency once, with a sign and a name', () => {
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length)
    for (const c of CURRENCIES) expect(c.sign && c.name && c.where, c.code).toBeTruthy()
  })
  it('found by a name, a code, a sign, a country or an English word; the exact code first', () => {
    expect(searchCurrencies('рубль').map((c) => c.code)).toEqual(['RUB', 'BYN'])
    expect(searchCurrencies('usd')[0].code).toBe('USD')
    expect(searchCurrencies('₸')[0].code).toBe('KZT')
    expect(searchCurrencies('япония')[0].code).toBe('JPY')
    expect(searchCurrencies('swiss franc')[0].code).toBe('CHF')
    expect(searchCurrencies('').length).toBe(CURRENCIES.length)
    expect(searchCurrencies('нет такой')).toEqual([])
  })
})
