import { diffArrays } from 'diff'

/**
 * Two changes of one text brought together (a three-way merge): changes at different places are both kept; the same
 * change made on both sides is kept once; where they overlap `ours` stays, and `conflict` says the other side's
 * version has to be kept apart.
 */
export interface MergedText {
  text: string
  conflict: boolean
}

/** Pieces `from..to` of the base replaced by `put` (from = to — put in between). */
interface Hunk {
  from: number
  to: number
  put: string[]
}
type Side = 'ours' | 'theirs'
interface MergedPieces {
  pieces: string[]
  conflict: boolean
}
/** What two overlapping changes of `base` become (undefined — they cannot be put together). */
type Resolve = (base: string[], ours: string[], theirs: string[]) => string[] | undefined

/** The comparing's differences at most: past it the side's change is one replace of the whole middle. */
const MAX_EDITS = 1000

const samePieces = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** The replaces that turn `base` into `next`, first place first. */
function hunksOf(base: string[], next: string[]): Hunk[] {
  let s = 0
  while (s < base.length && s < next.length && base[s] === next[s]) s++
  let e = 0
  while (e < base.length - s && e < next.length - s && base[base.length - 1 - e] === next[next.length - 1 - e]) e++
  const old = base.slice(s, base.length - e)
  const now = next.slice(s, next.length - e)
  if (!old.length && !now.length) return []
  const parts = diffArrays(old, now, { maxEditLength: MAX_EDITS })
  if (!parts) return [{ from: s, to: s + old.length, put: now }]
  const out: Hunk[] = []
  let at = s
  let cur: Hunk | undefined
  for (const p of parts) {
    if (!p.added && !p.removed) {
      cur = undefined
      at += p.value.length
      continue
    }
    if (!cur) out.push((cur = { from: at, to: at, put: [] }))
    if (p.added) cur.put.push(...p.value)
    else cur.to = at += p.value.length
  }
  return out
}

/** `base` from `lo` to `hi` with a side's replaces in it. */
function applied(base: string[], lo: number, hi: number, hunks: readonly Hunk[]): string[] {
  const out: string[] = []
  let at = lo
  for (const h of hunks) {
    out.push(...base.slice(at, h.from), ...h.put)
    at = h.to
  }
  return [...out, ...base.slice(at, hi)]
}

/** Both sides' changes put into `base`; `touching` — changes side by side count as overlapping too. */
function mergePieces(base: string[], ours: string[], theirs: string[], touching: boolean, resolve: Resolve): MergedPieces {
  const all = [...hunksOf(base, ours).map((h) => ({ ...h, side: 'ours' as Side })), ...hunksOf(base, theirs).map((h) => ({ ...h, side: 'theirs' as Side }))].sort((a, b) => a.from - b.from || a.to - b.to)
  const pieces: string[] = []
  let conflict = false
  let at = 0
  for (let i = 0; i < all.length; ) {
    const lo = all[i].from
    let hi = all[i].to
    const place = [all[i++]]
    // (two put in at one point meet; one put in at the edge of a replaced part does not)
    const meets = (h: Hunk) => (touching ? h.from <= hi : h.from < hi || (h.from === lo && h.to === lo && hi === lo))
    while (i < all.length && meets(all[i])) {
      hi = Math.max(hi, all[i].to)
      place.push(all[i++])
    }
    const of = (side: Side) => place.filter((h) => h.side === side)
    const mine = applied(base, lo, hi, of('ours'))
    const other = applied(base, lo, hi, of('theirs'))
    pieces.push(...base.slice(at, lo))
    at = hi
    if (!of('theirs').length || samePieces(mine, other)) pieces.push(...mine)
    else if (!of('ours').length) pieces.push(...other)
    else {
      const both = resolve(base.slice(lo, hi), mine, other)
      conflict ||= !both
      pieces.push(...(both ?? mine))
    }
  }
  pieces.push(...base.slice(at))
  return { pieces, conflict }
}

const blank = (s: string) => !s.trim()
/** `part` is in `whole` as it is, piece after piece. */
const holds = (whole: string[], part: string[]) => whole.some((_, i) => samePieces(whole.slice(i, i + part.length), part))

/** One line changed on both sides: its changed words apart — both kept. */
function mergeLine(base: string, ours: string, theirs: string): string | undefined {
  if (ours === theirs || theirs === base) return ours
  if (ours === base) return theirs
  const words = (s: string) => s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? []
  const m = mergePieces(words(base), words(ours), words(theirs), true, () => undefined)
  return m.conflict ? undefined : m.pieces.join('')
}

const mergeLines: Resolve = (base, ours, theirs) => {
  // both put lines in at one point (or where only blank ones were): both kept, what both have — once
  if (base.every(blank)) {
    if (holds(ours, theirs)) return ours
    if (holds(theirs, ours)) return theirs
    const known = new Set(ours.filter((l) => !blank(l)))
    return theirs.some((l) => known.has(l)) ? undefined : [...ours, ...theirs]
  }
  if (ours.length !== base.length || theirs.length !== base.length) return undefined
  const lines = base.map((b, i) => mergeLine(b, ours[i], theirs[i]))
  return lines.every((l) => l !== undefined) ? (lines as string[]) : undefined
}

/** `ours` and `theirs`, both made from `base`, brought together (line ends — `\n`). */
export function mergeText(base: string, ours: string, theirs: string): MergedText {
  if (ours === theirs || theirs === base) return { text: ours, conflict: false }
  if (ours === base) return { text: theirs, conflict: false }
  const m = mergePieces(base.split('\n'), ours.split('\n'), theirs.split('\n'), false, mergeLines)
  return { text: m.pieces.join('\n'), conflict: m.conflict }
}
