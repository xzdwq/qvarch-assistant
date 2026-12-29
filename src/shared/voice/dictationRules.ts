/**
 * How dictated text looks where it is put: the person's own rules, each «find by a regular expression — replace all»,
 * for the places it is ticked for. They go top to bottom, each over what the one above left.
 */

import { SPEECH_LANGUAGES, type SpeechLanguage } from './speechModels'

/** The language of an area: '' — the one set for all speech. */
export type AreaLanguage = SpeechLanguage | ''
/**
 * Where the caret can be; `oneLine` — a line break has no place there (in a terminal it would run the command),
 * `language` — what is spoken there unless set otherwise (commands and addresses are English).
 */
export const DICTATION_AREAS = [
  { id: 'terminal', label: 'Терминал', oneLine: true, language: 'en' },
  { id: 'url', label: 'Адрес в браузере', oneLine: true, language: 'en' },
  { id: 'page', label: 'Страницы браузера', oneLine: false, language: '' },
  { id: 'note', label: 'Блокнот', oneLine: false, language: '' },
  { id: 'other', label: 'Остальное', oneLine: false, language: '' },
] as const satisfies ReadonlyArray<{ id: string; label: string; oneLine: boolean; language: AreaLanguage }>
export type DictationArea = (typeof DICTATION_AREAS)[number]['id']
/** The language of each area. */
export type DictationLanguages = Record<DictationArea, AreaLanguage>
/** The app's own element says which area its fields are of: `data-dictation="terminal"` on it or around it. */
export const DICTATION_AREA_ATTR = 'data-dictation'
const isArea = (v: unknown): v is DictationArea => DICTATION_AREAS.some((a) => a.id === v)
/** An area as it was read; unknown — the rest. */
export const dictationAreaOr = (v: unknown): DictationArea => (isArea(v) ? v : 'other')

/** The languages as saved: an area not set or broken — its default. */
export function cleanDictationLanguages(v: unknown): DictationLanguages {
  const saved = (v ?? {}) as Partial<Record<DictationArea, unknown>>
  const known = (l: unknown): l is AreaLanguage => l === '' || SPEECH_LANGUAGES.some((x) => x.id === l)
  return Object.fromEntries(DICTATION_AREAS.map((a) => [a.id, known(saved[a.id]) ? saved[a.id] : a.language])) as DictationLanguages
}
/** The language to hear in an area (undefined — no field there); `general` — the one for all speech. */
export const dictationLanguage = (area: DictationArea | undefined, languages: DictationLanguages, general: SpeechLanguage): SpeechLanguage => (area && languages[area]) || general

export interface DictationRule {
  id: string
  on: boolean
  /** A regular expression (Unicode: `\b` and `\w` know Cyrillic too). */
  find: string
  /** `$1`, `$&`, `$<name>`; `\n`, `\t`; the case — `\l` `\u` (the next letter), `\L` `\U` … `\E`. */
  replace: string
  ignoreCase: boolean
  /** Empty — everywhere. */
  areas: DictationArea[]
}
/** Ready rules offered by «Добавить» (an ordinary rule then, to be changed at will). */
export const DICTATION_RULE_PRESETS: ReadonlyArray<{ label: string } & Pick<DictationRule, 'find' | 'replace' | 'ignoreCase'>> = [
  { label: 'Без точки в конце', find: '(?<!\\.)\\.$', replace: '', ignoreCase: false },
  { label: 'С маленькой буквы', find: '^\\p{Lu}(?!\\p{Lu})', replace: '\\l$&', ignoreCase: false },
  { label: 'Всё маленькими буквами', find: '.+', replace: '\\L$&', ignoreCase: false },
  { label: 'Без знаков препинания', find: '[.,!?;:…]+(?=\\s|$)', replace: '', ignoreCase: false },
  { label: 'Без пробелов', find: '\\s+', replace: '', ignoreCase: false },
  { label: 'Слова «новая строка» — перенос', find: '[.,]?\\s*\\bновая строка\\b[.,]?\\s*', replace: '\\n', ignoreCase: true },
]

const WORD = '\\p{L}\\p{N}_'
/** The classes that know only Latin letters, as Unicode ones: outside [ ] and inside it. */
const UNICODE_ESCAPES: Record<string, { out: string; inside?: string }> = {
  w: { out: `[${WORD}]`, inside: WORD },
  W: { out: `[^${WORD}]` },
  b: { out: `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))` },
  B: { out: `(?:(?<=[${WORD}])(?=[${WORD}])|(?<![${WORD}])(?![${WORD}]))` },
}
function unicodeSource(find: string): string {
  let inside = false
  return find.replace(/\\([\s\S])|[[\]]/g, (all, escaped: string | undefined) => {
    if (escaped === undefined) {
      inside = all === '['
      return all
    }
    const known = Object.hasOwn(UNICODE_ESCAPES, escaped) ? UNICODE_ESCAPES[escaped] : undefined
    return (inside ? known?.inside : known?.out) ?? all
  })
}
const regexOf = (r: Pick<DictationRule, 'find' | 'ignoreCase'>): RegExp => new RegExp(unicodeSource(r.find), r.ignoreCase ? 'giu' : 'gu')

/** Why a rule does nothing; undefined — it works. */
export function dictationRuleProblem(r: Pick<DictationRule, 'find' | 'ignoreCase'>): string | undefined {
  if (!r.find) return 'Не указано, что искать'
  try {
    regexOf(r)
    return undefined
  } catch (e) {
    return `Ошибка в выражении: ${(e instanceof Error ? e.message : String(e)).replace(/^Invalid regular expression: /, '')}`
  }
}

const lower = (s: string): string => s.toLocaleLowerCase('ru')
const upper = (s: string): string => s.toLocaleUpperCase('ru')
const same = (s: string): string => s
/** `\L` and the like: the case of all that follows, till `\E`. */
const CASE_ALL: Record<string, (s: string) => string> = { L: lower, U: upper, E: same }
/** `\l` and `\u`: the case of the next letter. */
const CASE_ONE: Record<string, (s: string) => string> = { l: lower, u: upper }
const CHARS: Record<string, string> = { n: '\n', t: '\t', '\\': '\\', $: '$' }

/** What a match is replaced with. */
function expand(replace: string, match: string, groups: readonly (string | undefined)[], named: Record<string, string | undefined>): string {
  let out = ''
  let all = same
  let one: ((s: string) => string) | undefined
  const put = (s: string) => {
    if (!s) return
    const cased = all(s)
    const first = String.fromCodePoint(cased.codePointAt(0)!)
    out += one ? one(first) + cased.slice(first.length) : cased
    one = undefined
  }
  for (const [token, escaped, ref] of replace.matchAll(/\\([ntLUElu\\$])|\$(&|\d|<[^>]+>)|[\s\S]/gu)) {
    if (ref) put((ref === '&' ? match : ref.startsWith('<') ? named[ref.slice(1, -1)] : groups[Number(ref) - 1]) ?? '')
    else if (escaped && escaped in CASE_ALL) all = CASE_ALL[escaped]
    else if (escaped && escaped in CASE_ONE) one = CASE_ONE[escaped]
    else put(escaped ? CHARS[escaped] : token)
  }
  return out
}
function applyRule(text: string, r: DictationRule): string {
  return text.replace(regexOf(r), (match: string, ...rest: unknown[]) => {
    const last = rest.at(-1)
    const named = typeof last === 'object' ? (last as Record<string, string | undefined>) : {}
    const groups = rest.slice(0, rest.findIndex((x) => typeof x === 'number')) as (string | undefined)[]
    return expand(r.replace, match, groups, named)
  })
}
/** The spaces a removed word leaves: one between words, none at the ends or around a line break. */
const tidy = (text: string): string =>
  text
    .replace(/ {2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/^ +| +$/g, '')

/** A dictated text as its area's rules make it. */
export function formatDictated(text: string, rules: readonly DictationRule[], area: DictationArea): string {
  const mine = rules.filter((r) => r.on && (!r.areas.length || r.areas.includes(area)) && !dictationRuleProblem(r))
  if (!mine.length) return text
  const made = tidy(mine.reduce(applyRule, text))
  return DICTATION_AREAS.find((a) => a.id === area)?.oneLine ? made.replace(/\s*\n\s*/g, ' ').trim() : made
}

/** The rules as saved (from a file, from the window): plain, whole, broken entries dropped. */
export function cleanDictationRules(v: unknown): DictationRule[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((r): r is Partial<DictationRule> & { id: string } => typeof r?.id === 'string')
    .map((r) => ({
      id: r.id,
      on: r.on !== false,
      find: String(r.find ?? ''),
      replace: String(r.replace ?? ''),
      ignoreCase: r.ignoreCase === true,
      areas: Array.isArray(r.areas) ? r.areas.filter(isArea) : [],
    }))
}
