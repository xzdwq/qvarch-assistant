import { CalcError, freshNum, functionOf } from './functions'
import { parsed, type Parsed } from './parse'
import { tokensOf, type Token } from './tokens'

/** The calculator of the search line and the AI: an example as people write one, its answer, exact. */

const LENGTH_MAX = 300
/** Digits an answer that does not end is shown with; a whole number is shown whole up to so many. */
const DIGITS = 15
const WHOLE_DIGITS = 30
/** Smaller than this (its power of ten) — 1e-12. */
const SMALLEST = -10

export interface Example extends Parsed {
  /** As typed, what is not finished left out and the brackets closed. */
  text: string
}

/** The words that only join two values. */
const JOINS = new Set(['от', 'of', 'из', 'mod', 'остаток'])
/** After this piece something else must come. */
const unfinished = (t: Token): boolean => t.kind === 'open' || t.kind === 'sep' || (t.kind === 'op' && !/[%!°]/.test(t.text)) || (t.kind === 'name' && (JOINS.has(t.text) || !!functionOf(t.text)))

/** An example, one being typed too («(2+3)*» — «(2+3)»); not one — none. */
export function readExample(typed: string): Example | undefined {
  const text = typed.trim().replace(/\s*=$/, '')
  if (!text || text.length > LENGTH_MAX) return undefined
  const list = tokensOf(text)
  while (list?.length && unfinished(list[list.length - 1])) list.pop()
  if (!list?.length) return undefined
  const open = list.reduce((n, t) => n + (t.kind === 'open' ? 1 : t.kind === 'close' ? -1 : 0), 0)
  const end = list[list.length - 1].end
  const closing = Array.from({ length: Math.max(0, open) }, (): Token => ({ kind: 'close', text: ')', end }))
  const read = parsed([...list, ...closing])
  return read && { ...read, text: text.slice(0, end) + ')'.repeat(closing.length) }
}

// ---------- what only looks like an example ----------
const digitsOf = (s: string): string => s.replace(/\D/g, '')
const YEAR = '(?:19|20)\\d{2}'
const MONTH = '(?:0?[1-9]|1[0-2])'
const DAY = '(?:0?[1-9]|[12]\\d|3[01])'
const OTHER: ReadonlyArray<(s: string) => boolean> = [
  // a task's key
  (s) => /^\p{L}[\p{L}\d]*-\d+$/u.test(s),
  // a date
  (s) => new RegExp(`^(?:${YEAR}([-/.])${MONTH}\\1${DAY}|${DAY}([-/.])${MONTH}\\2${YEAR}|${DAY}/${MONTH}/\\d{2})$`).test(s),
  // a phone
  (s) => /^\+?[\d\s()-]+$/.test(s) && (s.startsWith('+') ? digitsOf(s).length >= 10 : /^[78]\d{10}$/.test(digitsOf(s)) && (s.match(/[-()]/g) ?? []).length > 1),
  // a number as a code has it: 007-01 (not the thousands of 80 000)
  (s) => /(?<!\d[ \u00a0\u202f]?|[.,])0\d/.test(s),
]
/** A whole query that is to be counted: nothing else is written so. */
export function isExample(query: string): boolean {
  const s = query.trim()
  return !!readExample(s)?.counts && !OTHER.some((is) => is(s))
}

// ---------- the answer ----------
interface Answer {
  text: string
  /** Not all of its digits are here. */
  near: boolean
}
const GAP = '\u00a0'
function answerOf(e: Example): Answer {
  freshNum()
  const n = e.value()
  if (n.isNaN()) throw new CalcError('такого значения нет')
  if (!n.isFinite()) throw new CalcError('слишком большое число')
  // (the last digits kept are not to be trusted)
  const sure = n.toSignificantDigits(WHOLE_DIGITS)
  const shown = sure.isInteger() && sure.e < WHOLE_DIGITS ? sure : sure.toSignificantDigits(DIGITS)
  const plain = shown.isZero() || (shown.e >= SMALLEST && shown.e < WHOLE_DIGITS)
  const text = plain ? shown.toFixed() : shown.toExponential()
  // (the fraction's sign as it was typed)
  return { text: /\.\d/.test(e.text) ? text : text.replace('.', ','), near: !shown.eq(sure) }
}
const apart = (s: string): string => s.replace(/^(-?)(\d{4,})(?!\d*e)/, (_, sign: string, n: string) => sign + n.replace(/\B(?=(\d{3})+$)/g, GAP))
/** An error of the counting itself (a number out of what can be counted) said in words. */
function counted<T>(text: string, done: (a: Answer, e: Example) => T, failed: (why: string) => T): T {
  const e = readExample(text)
  if (!e) return failed('это не пример')
  try {
    return done(answerOf(e), e)
  } catch (x) {
    return failed(x instanceof CalcError ? x.message : 'не получилось посчитать')
  }
}
/** The example with its answer, or with why there is none: «1/3 ≈ 0,333…», «5/0 — на ноль делить нельзя». */
export const answerLine = (text: string): string => counted(text, (a, e) => `${e.text} ${a.near ? '≈' : '='} ${apart(a.text)}`, (why) => `${text} — ${why}`)
/** The answer alone, to be copied or counted on with; none — there is no answer. */
export const answerText = (text: string): string | undefined => counted<string | undefined>(text, (a) => a.text, () => undefined)
