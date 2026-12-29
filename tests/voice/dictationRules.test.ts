import { describe, expect, it } from 'vitest'
import { DictatedText } from '../../src/shared/voice/dictatedText'
import { cleanDictationLanguages, cleanDictationRules, dictationLanguage, DICTATION_AREAS, DICTATION_RULE_PRESETS, dictationRuleProblem, formatDictated, type DictationArea, type DictationRule } from '../../src/shared/voice/dictationRules'

const rule = (find: string, replace = '', o: Partial<DictationRule> = {}): DictationRule => ({ id: find, on: true, find, replace, ignoreCase: false, areas: [], ...o })
const preset = (label: string): DictationRule => {
  const p = DICTATION_RULE_PRESETS.find((x) => x.label === label)
  if (!p) throw new Error(label)
  return rule(p.find, p.replace, { ignoreCase: p.ignoreCase })
}
const made = (text: string, ...rules: DictationRule[]) => formatDictated(text, rules, 'note')

describe('the rules of a dictated text', () => {
  it('every ready one works', () => {
    for (const p of DICTATION_RULE_PRESETS) expect(dictationRuleProblem(p), p.label).toBeUndefined()
    expect(made('Раз. Два.', preset('Без точки в конце'))).toBe('Раз. Два')
    expect(made('Ну...', preset('Без точки в конце'))).toBe('Ну...')
    expect(made('Раз? Да!', preset('Без точки в конце'))).toBe('Раз? Да!')
    expect(made('Привет, Анна', preset('С маленькой буквы'))).toBe('привет, Анна')
    expect(made('API готов', preset('С маленькой буквы'))).toBe('API готов')
    expect(made('Привет, API', preset('Всё маленькими буквами'))).toBe('привет, api')
    expect(made('Раз, два: 10.5 и a.ru.', preset('Без знаков препинания'))).toBe('Раз два 10.5 и a.ru')
    expect(made('пример точка', preset('Без пробелов'))).toBe('примерточка')
    expect(made('Раз. Новая строка. Два', preset('Слова «новая строка» — перенос'))).toBe('Раз\nДва')
  })
  it('all matches, in order, each over the one above', () => {
    expect(made('а б а', rule('а', 'б'), rule('б', 'в'))).toBe('в в в')
  })
  it('a word is a word in Cyrillic too, whatever its case', () => {
    expect(made('Джира и поджираф', rule('\\bджира\\b', 'Jira', { ignoreCase: true }))).toBe('Jira и поджираф')
    expect(made('раз два', rule('(\\w+) ([\\w-]+)', '$2 $1'))).toBe('два раз')
  })
  it('groups, names, the case, a dollar', () => {
    expect(made('раз два', rule('(?<a>раз) (два)', '\\U$<a>\\E \\u$2 \\$ $3'))).toBe('РАЗ Два $')
  })
  it('a removed word leaves no double space', () => {
    expect(made('ну раз ну два ну', rule('\\bну\\b'))).toBe('раз два')
  })
  it('only in its places; switched off or broken — nowhere', () => {
    const r = rule('а', 'б', { areas: ['terminal'] })
    expect(DICTATION_AREAS.filter((a) => formatDictated('а', [r], a.id) === 'б').map((a) => a.id)).toEqual(['terminal'])
    expect(made('а', rule('а', 'б', { on: false }))).toBe('а')
    expect(dictationRuleProblem(rule('('))).toContain('Ошибка в выражении')
    expect(made('а', rule('('), rule(''), rule('а', 'б'))).toBe('б')
  })
  it('a line break never gets into a terminal or an address', () => {
    const at = (area: DictationArea) => formatDictated('раз два\n', [rule(' ', '\\n')], area)
    expect([at('terminal'), at('url'), at('page')]).toEqual(['раз два', 'раз два', 'раз\nдва\n'])
  })
  it('saved ones come back whole and plain, broken entries dropped', () => {
    expect(cleanDictationRules(undefined)).toEqual([])
    expect(cleanDictationRules([null, {}, { id: 'a', find: 'x', areas: ['note', 'nowhere'] }])).toEqual([{ id: 'a', on: true, find: 'x', replace: '', ignoreCase: false, areas: ['note'] }])
  })
})

describe('the language of a place', () => {
  it('commands and addresses — English, the rest — the general one; as set, when set', () => {
    const fresh = cleanDictationLanguages(undefined)
    expect(DICTATION_AREAS.map((a) => dictationLanguage(a.id, fresh, 'auto'))).toEqual(['en', 'en', 'auto', 'auto', 'auto'])
    const set = cleanDictationLanguages({ terminal: '', note: 'ru', url: 'xx' })
    expect(DICTATION_AREAS.map((a) => dictationLanguage(a.id, set, 'auto'))).toEqual(['auto', 'en', 'auto', 'ru', 'auto'])
    expect(dictationLanguage(undefined, set, 'ru')).toBe('ru')
  })
})

/** Phrases said one after another into a field; `typed` — what the person adds after the first. */
function said(rules: DictationRule[], phrases: string[], typed = ''): string {
  const text = new DictatedText((t) => made(t, ...rules))
  let field = ''
  phrases.forEach((p, i) => {
    field += text.add(field.slice(-1), p)
    text.taken()
    if (!i) field += typed
  })
  return field
}
describe('a dictation put in phrase by phrase', () => {
  const plain = [preset('Без точки в конце'), preset('С маленькой буквы')]
  it('reads as the whole of it by the rules', () => {
    expect(said([], ['Раз.', 'Два.'])).toBe('Раз. Два.')
    expect(said(plain, ['Раз.', 'Два.', 'Три.'])).toBe('раз. Два. Три')
    expect(said([preset('Без пробелов')], ['а б', 'в'])).toBe('абв')
    expect(said([preset('Слова «новая строка» — перенос')], ['Раз.', 'Новая строка.', 'Два.'])).toBe('Раз.\nДва.')
  })
  it('the person typed meanwhile: a new beginning, no full stop out of nowhere', () => {
    expect(said(plain, ['Раз.', 'Два.'], '; ')).toBe('раз; два')
  })
  it('a rule over the border of phrases: what is put in stays', () => {
    expect(said([rule('а б', 'в')], ['а', 'б'])).toBe('а б')
  })
  it('not taken: the same phrase comes again whole', () => {
    const text = new DictatedText((t) => made(t, ...plain))
    expect(text.add('', 'Раз.')).toBe('раз')
    expect(text.add('', 'Раз. Два.')).toBe('раз. Два')
  })
})
