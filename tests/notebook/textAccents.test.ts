import { describe, expect, it } from 'vitest'
import { textAccents, type TextAccent } from '../../src/shared/notebook/textAccents'

/** The accents of a line as «kind:text». */
const of = (line: string, dates: { at: number; len: number }[] = []) => textAccents(line, dates).map((a) => `${a.kind}:${line.slice(a.at, a.at + a.len)}`)
const kinds = (line: string, kind: TextAccent) => textAccents(line).filter((a) => a.kind === kind).map((a) => line.slice(a.at, a.at + a.len))

describe('accents of plain text', () => {
  it('a line of a card: its label, number, quote, separators, date', () => {
    const line = 'МА: МА «Техногрупп» · Поставщик · № 2000529088 · заявки до 27.11.2026 12:00'
    const at = line.indexOf('27.11.2026')
    expect(of(line, [{ at, len: 16 }])).toEqual(['label:МА:', 'quote:«Техногрупп»', 'sep:·', 'sep:·', 'number:№ 2000529088', 'sep:·', 'date:27.11.2026 12:00'])
  })
  it('times, not labels', () => {
    expect(of('Созвон в 12:00 и 9:30')).toEqual(['date:12:00', 'date:9:30'])
    expect(kinds('12:00: начало', 'label')).toEqual([])
  })
  it('numbers: groups of three, signs, units; a lone digit is none', () => {
    expect(kinds('итого 1 250 000 ₽ и 15 %', 'number')).toEqual(['1 250 000 ₽', '15 %'])
    expect(kinds('шаг 5 из 7', 'number')).toEqual([])
    expect(kinds('вес 10кг, 2-й раз', 'number')).toEqual(['10кг', '2-й'])
    expect(kinds('задача #42 и $300', 'number')).toEqual(['$300'])
  })
  it('codes: letters with digits or «_»', () => {
    expect(kinds('НРП_V12_2000 и V12, ABC-123, plain_name', 'code')).toEqual(['НРП_V12_2000', 'V12', 'ABC-123', 'plain_name'])
  })
  it('capitals: three letters or more, any alphabet with case', () => {
    expect(kinds('СЕВЕРСТАЛЬ-МЕТИЗ и API, но не PG и не Слово', 'caps')).toEqual(['СЕВЕРСТАЛЬ-МЕТИЗ', 'API'])
  })
  it('quotes: «», “”, „“ and straight ones; not inches or apostrophes', () => {
    expect(kinds('«а» “b” „c“ "d" и 5" экран, it\'s', 'quote')).toEqual(['«а»', '“b”', '„c“', '"d"'])
  })
  it('asides, not calls, list numbers or smiles', () => {
    expect(kinds('лента (группа V12) и f(x), 1) пункт :)', 'aside')).toEqual(['(группа V12)'])
  })
  it('labels: a few words before the colon, list marks and boxes before them', () => {
    expect(kinds('- [ ] Кто отвечает: Иван', 'label')).toEqual(['Кто отвечает:'])
    expect(kinds('PG: Ленты', 'label')).toEqual(['PG:'])
    expect(kinds('Это длинное предложение. Потом: что-то', 'label')).toEqual([])
    expect(kinds('# Заголовок: часть', 'label')).toEqual([])
  })
  it("the Markdown's own parts are left alone", () => {
    expect(of('`V12 «x»` [ABC 2000](https://a.b/V12) https://site.com/a_b2 mail@x.org #tag2024 [[Note 12]]')).toEqual([])
  })
  it("a table's bars are no separators", () => {
    expect(kinds('| a | b |', 'sep')).toEqual([])
    expect(kinds('a | b', 'sep')).toEqual(['|'])
  })
  it('emoji keep the places of the accents', () => {
    const line = '🔥 срок: V12'
    expect(of(line)).toEqual(['label:🔥 срок:', 'code:V12'])
  })
})
