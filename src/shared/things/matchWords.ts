import { normal, stemsOf } from '../notebook/kbQuery'

/** How a query's words are matched to a thing's name and words. */

export { normal }
/** A query's words, each cut to its stem (word forms match). */
export const queryStems = stemsOf

const EN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,."
const RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю'
const TO_RU = new Map([...EN].map((c, i) => [c, RU[i]]))
const TO_EN = new Map([...RU].map((c, i) => [c, EN[i]]))
/** The same keys with Shift: their signs are not made small by lower case (the letters are). */
const SHIFTED = new Map([...'~{}:"<>'].map((c, i) => [c, '`[];\',.'[i]]))
/** The query as typed in the other keyboard layout («ntvf» — «тема»); none — it has no letters, or those of both. */
export function otherLayout(q: string): string | undefined {
  const s = [...q.toLowerCase()].map((c) => SHIFTED.get(c) ?? c).join('')
  const latin = /[a-z]/.test(s)
  if (latin === /[а-яё]/.test(s)) return undefined
  const map = latin ? TO_RU : TO_EN
  return [...s].map((c) => map.get(c) ?? c).join('')
}

/** How well a query names a thing: a whole word, the name's start, the start of a word, a part of one. */
const WEIGHT = { whole: 10_000, start: 1000, wordStart: 500, part: 100 } as const
/** A part of a word counts from this many letters (fewer are in everything). */
const PART_MIN = 3
/** Words as they are typed whole: a key (ABC-12) is one. */
const TOKEN = /[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*/gu

/** A thing's name and words taken apart: once for a thing asked about again and again (each letter typed). */
export interface MatchText {
  name: string
  named: readonly string[]
  parts: readonly string[]
}
export function matchText(title: string, words: string): MatchText {
  const name = normal(title)
  const named: readonly string[] = name.match(TOKEN) ?? []
  const parts = [...named, ...(normal(words).match(TOKEN) ?? [])].flatMap((t) => (t.includes('-') ? [t, ...t.split('-')] : [t]))
  return { name, named, parts }
}
/** The weight of a thing for a query (`stems` — queryStems of it); 0 — not it. */
export const matchWeight = (title: string, words: string, stems: readonly string[], q: string): number => (stems.length ? weightOf(matchText(title, words), stems, normal(q).trim()) : 0)
/** The same of one taken apart before (`want` — the query, normal). */
export function weightOf({ name, named, parts }: MatchText, stems: readonly string[], want: string): number {
  if (!stems.length) return 0
  // (whole — by its name only: a word it merely mentions does not make it the thing asked about)
  if (name === want || named.includes(want)) return WEIGHT.whole
  if (name.startsWith(want)) return WEIGHT.start
  if (stems.every((s) => parts.some((p) => p.startsWith(s)))) return WEIGHT.wordStart
  if (stems.every((s) => parts.some((p) => p.startsWith(s) || (s.length >= PART_MIN && p.includes(s))))) return WEIGHT.part
  return 0
}
/** What is looked for by whole phrases of its own too («создать заметку»): each as good as its name. */
export interface CalledText extends MatchText {
  phrases: ReadonlySet<string>
}
export const calledText = (title: string, phrases: readonly string[], place = ''): CalledText => ({ ...matchText(title, `${phrases.join(' ')} ${place}`), phrases: new Set(phrases.map((p) => normal(p).trim())) })
export const calledWeight = (t: CalledText, stems: readonly string[], want: string): number => (t.phrases.has(want) ? WEIGHT.whole : weightOf(t, stems, want))
/** The query names it whole (its name, its key). */
export const isWholeMatch = (weight: number): boolean => weight >= WEIGHT.whole
/** The weight of what is named whole. */
export const WHOLE = WEIGHT.whole
/** The query names it, if only by its words' starts (not by a part inside a word). */
export const isNamed = (weight: number): boolean => weight >= WEIGHT.wordStart
