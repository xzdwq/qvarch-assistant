import { CURRENCIES } from './currencies'

/**
 * A cell's text as a number — the one reading of numbers written by hand in a note (a table's totals and sort, a
 * chart's values, progress): «1 234,5», «1,234.50», «1.234,50», «1'234», «−12», «,5», with a currency's sign or code
 * before or after it («33¥», «₽ 200», «100 USD», «200 руб.») or a percent («15%»). Anything else — undefined
 * (letters, two numbers, a date, a range): such a cell is skipped, never an error.
 */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** What a number may be written with: any currency symbol, every currency's sign and code, the rouble's short words, a percent. */
const UNIT_WORDS = [...new Set([...CURRENCIES.flatMap((c) => [c.sign, c.code]), 'руб.', 'руб', 'р.', '%'])].sort((a, b) => b.length - a.length)
const UNIT = `(?:\\p{Sc}|${UNIT_WORDS.map(escapeRe).join('|')})`
/** A sign, a unit before, the number, a unit after (the units — one each side at most). */
const WRITTEN = new RegExp(`^([+\\-−]?)\\s*(?:${UNIT}\\s*)?(.*?)(?:\\s*${UNIT})?$`, 'iu')

export function cellNumber(s: string): number | undefined {
  const m = WRITTEN.exec(String(s ?? '').trim())
  if (!m) return undefined
  // (a minus before a unit: «−$5», «-₽200»; a plus says nothing)
  const sign = m[1] && m[1] !== '+' ? '-' : ''
  const tr = m[2]
  // spaces inside — only between thousands («1 234 567,5»); «10 5» is two numbers, not 105
  if (/\d\s+\d/.test(tr) && !/^[+-]?\d{1,3}(\s\d{3})+([.,]\d+)?$/.test(tr)) return undefined
  // («1'234» — thousands apart by an apostrophe)
  const body = tr.replace(/\s/g, '').replace(/(\d)['’](?=\d{3}(\D|$))/g, '$1')
  const own = /^[+-]/.exec(body)?.[0] ?? ''
  // (a sign both before the unit and at the number — not a number)
  if (sign && own) return undefined
  const digits = WRITINGS.map((w) => w(body.slice(own.length))).find((d) => d !== undefined)
  if (digits === undefined) return undefined
  const v = Number((sign || own) + digits)
  return Number.isFinite(v) ? v : undefined
}

/**
 * How the digits are written, each tried in turn (the plain number as JavaScript reads it; none — not this way):
 * one mark — the fraction's («1,5», «1.5», «,5»); marks between groups of three — thousands, the other mark after
 * them the fraction's («1,234,567.5», «1.234.567,5»). A date («23.12.2026») is none of them.
 */
const WRITINGS: Array<(s: string) => string | undefined> = [
  (s) => (/^(\d+[.,]?\d*|[.,]\d+)$/.test(s) ? s.replace(',', '.') : undefined),
  (s) => (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : undefined),
  (s) => (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : undefined),
]
