/**
 * The word at a place of a text, as «copy» takes it with nothing selected: what stands between two blanks — an
 * address, an e-mail, a login, a password — without the Markdown signs, quotes and brackets put around it and the
 * comma or dot after it.
 */

const URL = /[a-z][a-z\d+.-]*:\/\/[^\s<>"'`|]+/gi
/** Signs that go when they stand on both sides (`_` is not one: it is a part of names). */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['**', '**'], ['~~', '~~'], ['==', '=='], ['*', '*'], ['`', '`'], ['"', '"'], ["'", "'"], ['«', '»'], ['“', '”'], ['(', ')'], ['[', ']'], ['<', '>'],
]
const TRAILING = /[.,;:]+$/

/** An address without what the sentence put after it: a dot, a bracket opened before it. */
function trimUrl(url: string): string {
  for (let s = url; ; ) {
    const cut = s.replace(/[.,;:!?*]+$/, '')
    const open = [')', ']'].some((b, i) => cut.endsWith(b) && !cut.includes('(['[i]))
    const next = open ? cut.slice(0, -1) : cut
    if (next === s) return s
    s = next
  }
}
/** A word without the signs around it (nothing but signs — as it is). */
function trimWord(word: string): string {
  let s = word
  for (let was = ''; was !== s; ) {
    was = s
    const cut = s.replace(TRAILING, '')
    if (cut) s = cut
    for (const [a, b] of PAIRS) {
      if (s.length > a.length + b.length && s.startsWith(a) && s.endsWith(b)) s = s.slice(a.length, -b.length)
      // (one of a pair, the other — at another word)
      else if (a !== b && s.length > 1 && s.startsWith(a) && !s.includes(b)) s = s.slice(a.length)
      else if (a !== b && s.length > 1 && s.endsWith(b) && !s.includes(a)) s = s.slice(0, -b.length)
    }
  }
  return s.replace(/^mailto:/i, '')
}

/** The word the place `at` is in or right after (none — a blank there). */
export function wordAt(text: string, at: number): string | undefined {
  const inWord = (i: number) => i >= 0 && i < text.length && !/\s/.test(text[i])
  let from = Math.max(0, Math.min(at, text.length))
  let to = from
  while (inWord(from - 1)) from--
  while (inWord(to)) to++
  if (from === to) return undefined
  const run = text.slice(from, to)
  for (const m of run.matchAll(URL)) if (from + m.index <= at && at <= from + m.index + m[0].length) return trimUrl(m[0])
  return trimWord(run)
}

/** A text as a menu's line names it: one line, cut. */
export const menuWord = (s: string, max = 28): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s)
