import { describe, expect, it } from 'vitest'
import { Num } from '../../src/shared/calc/functions'
import { answerLine, answerText, isExample, readExample } from '../../src/shared/calc/calc'

/** What an example comes to (its thousands apart by plain spaces); not an example — undefined. */
const counted = (text: string): string | undefined => {
  const e = readExample(text)
  return e && answerLine(e.text).replace(/\u00a0/g, ' ')
}
const answer = (text: string): string | undefined => counted(text)?.replace(/^.* [=≈—] /, '')

describe('the calculator', () => {
  it.each([
    ['1+1', '2'],
    ['2+2*2', '6'],
    ['(2+2)*2', '8'],
    ['0,1 + 0,2', '0,3'],
    ['0.1+0.2', '0.3'],
    ['10 − 4 × 2 ÷ 8', '9'],
    ['5 x 3', '15'],
    ['5 х 3', '15'],
    ['2^3^2', '512'],
    ['2**10', '1 024'],
    ['-2^2', '-4'],
    ['2^-1', '0,5'],
    ['10 % 3', '1'],
    ['10 mod 4', '2'],
    ['5!', '120'],
    ['2(3+4)', '14'],
    ['2pi', '6,28318530717959'],
    ['1+1=', '2'],
  ])('%s → %s', (text, want) => expect(answer(text)).toBe(want))

  it.each([
    ['1 250,50 * 2', '2 501'],
    ['1 000 000 + 1', '1 000 001'],
    ['1,234.50 * 2', '2 469'],
    ['1,234,567 + 1', '1 234 568'],
    [',5 + .5', '1'],
    ['2e3 + 1', '2 001'],
  ])('a number however it is written: %s → %s', (text, want) => expect(answer(text)).toBe(want))

  it.each([
    ['1000 + 15%', '1 150'],
    ['1000 - 15%', '850'],
    ['200 * 10%', '20'],
    ['15% от 2000', '300'],
    ['15% of 2000 + 100', '400'],
    ['100 + 10% * 2', '100,2'],
    ['10% + 5%', '0,15'],
    ['(1000 + 200) + 10%', '1 320'],
  ])('per cent as a calculator has it: %s → %s', (text, want) => expect(answer(text)).toBe(want))

  it.each([
    ['корень 16 + 9', '13'],
    ['корень из 144', '12'],
    ['√16', '4'],
    ['sqrt(2)^2', '2'],
    ['sqrt(2)^2 - 2', '0'],
    ['sin(pi)', '0'],
    ['sin(30°)', '0,5'],
    ['cos 60°', '0,5'],
    ['ln(e)', '1'],
    ['log(1000)', '3'],
    ['log(8; 2)', '3'],
    ['log2(8)', '3'],
    ['max(1; 5; 3)', '5'],
    ['min(2, 1)', '1'],
    ['округлить(2,345; 2)', '2,35'],
    ['округлить(2,5)', '3'],
    ['abs(-5)', '5'],
  ])('functions: %s → %s', (text, want) => expect(answer(text)).toBe(want))

  it('one that does not end is said to be near; a whole number is told whole', () => {
    expect(counted('1/3')).toBe('1/3 ≈ 0,333333333333333')
    expect(counted('1/3*3')).toBe('1/3*3 = 1')
    expect(answer('2^90')).toBe('1 237 940 039 285 380 274 899 124 224')
    expect(answer('10^40')).toBe('1e+40')
    expect(answer('1/10^12')).toBe('1e-12')
  })
  it('one not finished: what of it is there already', () => {
    expect(counted('(2+3)*')).toBe('(2+3) = 5')
    expect(counted('2*(3+4')).toBe('2*(3+4) = 14')
    expect(counted('2+2+корень(')).toBe('2+2 = 4')
  })
  it('one with no answer says why', () => {
    expect(counted('5/0')).toBe('5/0 — на ноль делить нельзя')
    expect(counted('5 % 0')).toBe('5 % 0 — на ноль делить нельзя')
    expect(counted('корень(-1)')).toBe('корень(-1) — такого значения нет')
    expect(counted('tan(90°)')).toBe('tan(90°) — на ноль делить нельзя')
    expect(counted('9^9^9^9')).toBe('9^9^9^9 — слишком большое число')
    expect(counted('5000!')).toContain('—')
    expect(counted('2,5!')).toContain('—')
  })
  it('one that failed leaves the next ones as quick and exact', () => {
    expect(counted('sin(10^2000)')).toBe('sin(10^2000) — слишком большой угол')
    // (decimal.js left with far more digits than asked, as its own errors leave it)
    Num.set({ precision: 5000 })
    answerLine('1/3')
    expect(Num.precision).toBe(40)
  })
  it('the answer goes on: its sign of a fraction as typed, no thousands apart', () => {
    expect(answerText('1000,5*2+0,5')).toBe('2001,5')
    expect(answerText('1000.5*2+0.5')).toBe('2001.5')
    expect(answerText('5/0')).toBeUndefined()
    expect(answer(`${answerText('2^90')}+1`)).toBe('1 237 940 039 285 380 274 899 124 225')
  })
  it('not to be counted at all', () => {
    for (const no of ['', '  ', 'план', '1 2', '1.2.3 + 1', '10.0.0.1', '2+', '2+кот', '(1+2))', '*5', 'constructor(1)', '__proto__ + 1', 'max(1)', '10 от 5', '5 км']) expect(isExample(no), no).toBe(false)
    for (const no of ['', 'план', '1 2', '2+кот', '(1+2))', '*5', 'constructor(1)', 'toString 5']) expect(readExample(no), no).toBeUndefined()
    expect(readExample(`1${'+1'.repeat(400)}`)).toBeUndefined()
  })
  it('a query that only looks like one is left to the search', () => {
    for (const no of ['5', '-5', '50%', '2026-12-30', '30.12.2026', '30/12/2026', '2026/12/30', '+7 999 123-45-67', '8-800-555-35-35', '8 (800) 555-35-35', 'ABC-12', 'e-5', 'pi', 'log 5', 'max 3', '007-01', '1.2.3-4']) expect(isExample(no), no).toBe(false)
    for (const yes of ['1+1', '10-2-3', '100-20', '80 000-150 000', '1/3', 'корень 16', 'sin(1)', 'log(5)', '15% от 2000', '0,5+1', '5/0', '2*(3', '1150/3', '2000-10', '1150-10-5', '2000/10/50']) expect(isExample(yes), yes).toBe(true)
  })
})
