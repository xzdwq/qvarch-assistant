/**
 * A piece of a text as it is seen: some of its places are drawn as something else (a sign hidden, a link as its name).
 * A place partly inside the piece counts as inside.
 */
export interface DrawnPlace {
  from: number
  to: number
  /** What is seen there ('' — nothing). */
  shown: string
}
export function shownPiece(text: string, places: readonly DrawnPlace[], from: number, to: number): string {
  let out = ''
  let at = from
  // (one inside another — the outer one is what is seen)
  for (const p of [...places].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (p.to <= at || p.from >= to || p.from === p.to) continue
    if (p.from < at && at > from) continue
    out += text.slice(at, Math.max(at, p.from)) + p.shown
    at = p.to
  }
  return at < to ? out + text.slice(at, to) : out
}
