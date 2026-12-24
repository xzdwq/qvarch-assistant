import { diffArrays } from 'diff'

/** One replace that turns a text into another: what differs between their common start and their common end. */
export interface Splice {
  at: number
  /** Characters removed at `at`. */
  del: number
  ins: string
}

/** A text's line ends as the app keeps them: `\n` alone (a file written elsewhere may have `\r\n`). */
export const withLf = (text: string): string => (text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text)

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff
/** The place `at` is inside a surrogate pair (an emoji's two halves). */
const splitsPair = (s: string, at: number) => at > 0 && at < s.length && isHighSurrogate(s.charCodeAt(at - 1)) && (s.charCodeAt(at) & 0xfc00) === 0xdc00

/** The smallest middle replace from `a` to `b` (null — they are the same). */
export function spliceOf(a: string, b: string): Splice | null {
  if (a === b) return null
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  // (a half of a pair is never left alone)
  if (splitsPair(a, s) || splitsPair(b, s)) s--
  let e = 0
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  if (splitsPair(a, a.length - e) || splitsPair(b, b.length - e)) e--
  return { at: s, del: a.length - s - e, ins: b.slice(s, b.length - e) }
}

/** How a changed middle is cut to be compared: by lines, what differs — by words, what differs — by characters. */
const CUTS: ReadonlyArray<(s: string) => string[]> = [(s) => s.match(/[^\n]*\n|[^\n]+/g) ?? [], (s) => s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? [], (s) => Array.from(s)]
/** The comparing's work at most (a comparison of `d` differences costs about d²): past it a place is one replace. */
const WORK_MAX = 400_000

/** The replaces from `a` to `b` added to `out`, first place first; `at` — where `a` is in the whole text. */
function refine(a: string, b: string, at: number, level: number, work: { left: number }, out: Splice[]): void {
  const one = spliceOf(a, b)
  if (!one) return
  const whole = { ...one, at: at + one.at }
  // (one comparison takes a part of the work left: the places after it are compared too)
  const maxEditLength = Math.floor(Math.sqrt(work.left / 4))
  if (!one.del || !one.ins || level === CUTS.length || maxEditLength < 2) return void out.push(whole)
  const old = a.slice(one.at, one.at + one.del)
  const parts = diffArrays(CUTS[level](old), CUTS[level](one.ins), { maxEditLength })
  if (!parts) {
    work.left -= maxEditLength ** 2
    return void out.push(whole)
  }
  work.left -= parts.reduce((n, p) => n + (p.added || p.removed ? p.value.length : 0), 0) ** 2
  let pos = 0
  let del = ''
  let ins = ''
  const flush = () => {
    if (del || ins) refine(del, ins, whole.at + pos - del.length, level + 1, work, out)
    del = ins = ''
  }
  for (const p of parts) {
    const text = p.value.join('')
    if (p.added) ins += text
    else {
      if (p.removed) del += text
      else flush()
      pos += text.length
    }
  }
  flush()
}

/**
 * The replaces from `a` to `b`, each place apart (a change at two places is two replaces: the text between them stays
 * as it is — what is anchored there, and others' edits there, keep). Last place first: applied in this order, each
 * one's position is still the old text's.
 */
export function splicesOf(a: string, b: string): Splice[] {
  const out: Splice[] = []
  refine(a, b, 0, 0, { left: WORK_MAX }, out)
  return out.reverse()
}
