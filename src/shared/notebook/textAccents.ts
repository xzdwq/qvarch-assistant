/**
 * Accents of a note's plain text — what the eye looks for in it: dates and times, numbers, codes, words in capitals,
 * quotes, asides in parentheses, a line's label («Срок:»), separators. By the shape of the text only (no language's
 * words), one line at a time, cheap; the Markdown's own parts (code, links, addresses, [[links]], #tags) are left
 * alone. The text is not changed — only marked.
 */

export const TEXT_ACCENTS = ['date', 'number', 'code', 'caps', 'quote', 'aside', 'label', 'sep'] as const
export type TextAccent = (typeof TEXT_ACCENTS)[number]
export interface AccentSpan {
  at: number
  len: number
  kind: TextAccent
}
/** A stretch of the line already known (a date found by its format). */
export interface KnownSpan {
  at: number
  len: number
}

/** The Markdown's own parts: not accented inside. */
const MASKS = [
  /`+[^`\n]*`+/g, // inline code
  /!?\[[^\]\n]*\]\([^)\n]*\)/g, // [text](address), a picture
  /\[\[[^\]\n]+\]\]/g, // [[a note]]
  /<[^<>\s][^<>\n]*>/g, // <address>, a tag of HTML
  /\b(?:https?:\/\/|www\.)[^\s<>]+/gi, // a bare address
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // an e-mail
  /(?<![\p{L}\p{N}_#])#[\p{L}\p{N}_/-]+/gu, // a #tag
  /==/g, // the marker's signs (==highlighted==)
]
/** A time of day: 9:30, 12:00:15. */
const TIME = /(?<![\p{L}\p{N}:])\d{1,2}:\d{2}(?::\d{2})?(?![\p{L}\p{N}:])/gu
/** «1 250 000»: groups of three after spaces (plain, no-break, thin) — one number. */
const GROUPED = /(?<![\p{L}\p{N}_.,])\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?![\p{L}\p{N}_])/gu
/** A word, a number or a code: letters and digits, joined by _ . - / inside. */
const TOKEN = /[\p{L}\p{N}_](?:[\p{L}\p{N}_.\-/]*[\p{L}\p{N}_])?/gu
/** «2-й», «5-ти»: a number's ending, not a code. */
const ORDINAL = /^\d+-\p{L}{1,3}$/u
/** «10кг», «5px»: a number with its unit. */
const WITH_UNIT = /^\d+(?:[.,]\d+)?\p{L}{1,3}$/u
const NUMERIC = /^\d[\d.,\-/]*$/
const SIGN_BEFORE = /(?:№\s?|\p{Sc}\s?)$/u
const SIGN_AFTER = /^\s?(?:%|‰|\p{Sc})/u
const SEP = /(?<=\s)(?:·|—|–|→|←|⇒|=>|->|\|)(?=\s)/g
const QUOTES = [/«[^«»\n]{1,300}»/g, /“[^“”\n]{1,300}”/g, /„[^„“”\n]{1,300}[“”]/g, /(?<![\p{L}\p{N}"])"(?=\S)[^"\n]{1,300}(?<=\S)"(?![\p{L}\p{N}"])/gu]
/** (an aside) — not a call «f(x)», not «1)» or «:)». */
const ASIDE = /(?<![\p{L}\p{N}_])\([^()\n]{1,200}\)/gu
/** A line's label: «Срок:», «- [ ] Кто:» — a few words before the first colon, a space after it. */
const LABEL = /^(\s*(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?)([^\s:\0#>|][^:\0\n]{0,40}?):(?=\s)/u
const LABEL_WORDS = 5

/** The accents of a line (by where they start); `dates` — the dates found in it by their formats. */
export function textAccents(line: string, dates: readonly KnownSpan[] = []): AccentSpan[] {
  const out: AccentSpan[] = []
  // the parts not to look into: the Markdown's own, the dates, the times, the numbers in groups — blanked
  // (index for index: the places stay)
  const blank = new Uint8Array(line.length)
  const fill = (at: number, len: number) => blank.fill(1, at, at + len)
  const free = (at: number, len: number) => !blank.subarray(at, at + len).includes(1)
  for (const re of MASKS) for (const m of line.matchAll(re)) fill(m.index, m[0].length)
  for (const d of dates) {
    out.push({ at: d.at, len: d.len, kind: 'date' })
    fill(d.at, d.len)
  }
  for (const m of line.matchAll(TIME)) {
    if (!free(m.index, m[0].length)) continue
    out.push({ at: m.index, len: m[0].length, kind: 'date' })
    fill(m.index, m[0].length)
  }
  /** A number with its sign before («№ 12», «$5») and after («15 %», «300 ₽»). */
  const number = (at: number, len: number): AccentSpan => {
    const before = SIGN_BEFORE.exec(line.slice(Math.max(0, at - 2), at))?.[0] ?? ''
    const after = SIGN_AFTER.exec(line.slice(at + len, at + len + 2))?.[0] ?? ''
    return { at: at - before.length, len: before.length + len + after.length, kind: 'number' }
  }
  for (const m of line.matchAll(GROUPED)) {
    if (!free(m.index, m[0].length)) continue
    out.push(number(m.index, m[0].length))
    fill(m.index, m[0].length)
  }
  const text = blanked(line, blank)

  // the words: numbers, codes, capitals
  for (const m of text.matchAll(TOKEN)) {
    const kind = tokenKind(m[0])
    if (kind === 'number') out.push(number(m.index, m[0].length))
    else if (kind) out.push({ at: m.index, len: m[0].length, kind })
  }
  // separators (a table's row has its own bars)
  if (!/^\s*\|/.test(text)) for (const m of text.matchAll(SEP)) out.push({ at: m.index, len: m[0].length, kind: 'sep' })
  // quotes and asides: around other accents (marks nest)
  for (const re of QUOTES) for (const m of text.matchAll(re)) out.push({ at: m.index, len: m[0].length, kind: 'quote' })
  for (const m of text.matchAll(ASIDE)) if (/[\p{L}\p{N}]/u.test(m[0])) out.push({ at: m.index, len: m[0].length, kind: 'aside' })
  const lb = LABEL.exec(text)
  if (lb && lb[2].trim().split(/\s+/).length <= LABEL_WORDS && !/[.!?]\s/.test(lb[2])) out.push({ at: lb[1].length, len: lb[2].length + 1, kind: 'label' })
  return out.sort((a, b) => a.at - b.at || b.len - a.len)
}

/** What a word is: a number, a code (letters with digits, or with «_»), capitals — or plain (undefined). */
function tokenKind(t: string): TextAccent | undefined {
  const digits = /\p{N}/u.test(t)
  const letters = /\p{L}/u.test(t)
  // a number: two digits or more (a lone digit is no accent)
  if (!letters) return NUMERIC.test(t) && t.replace(/\D/g, '').length >= 2 ? 'number' : undefined
  if (digits) return ORDINAL.test(t) || WITH_UNIT.test(t) ? 'number' : 'code'
  if (t.includes('_')) return 'code'
  // capitals: three letters or more, none small (letters without case — no capitals)
  const ls = t.replace(/[^\p{L}]/gu, '')
  return ls.length >= 3 && /\p{Lu}/u.test(ls) && !/\p{Ll}/u.test(ls) ? 'caps' : undefined
}

/** The line with the blanked units as «\0» (index for index, emoji's halves included). */
function blanked(line: string, blank: Uint8Array): string {
  const s: string[] = []
  for (let i = 0; i < line.length; i++) s.push(blank[i] ? '\0' : line[i])
  return s.join('')
}
