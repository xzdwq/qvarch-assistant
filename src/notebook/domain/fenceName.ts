/** The language's name on a code block's opening line (```sql): where it stands, how a picked one is written. */

/** An opening fence line taken apart (the name's place — columns; no name — both right after the marks). */
export interface FenceName {
  indent: string
  marks: string
  from: number
  to: number
  /** Nothing is written on the line after the name (no flags of a block). */
  last: boolean
}
export function fenceNameOf(line: string): FenceName | undefined {
  const m = /^(\s*)(`{3,}|~{3,})(\s*)([^\s`]*)([^`]*)$/.exec(line)
  if (!m) return undefined
  const [, indent, marks, gap, name, rest] = m
  const from = indent.length + marks.length + (name ? gap.length : 0)
  return { indent, marks, from, to: from + name.length, last: !rest.trim() }
}
/** The same for a cursor at the language: from the marks' end to the name's end (a space after the name — past it). */
export function fenceNameAt(line: string, col: number): FenceName | undefined {
  const f = fenceNameOf(line)
  return f && col >= f.indent.length + f.marks.length && col <= f.to ? f : undefined
}

/** A block just opened is closed further down already: the next fence line is a closing one, not another block's start. */
export function closedBelow(below: Iterable<string>, marks: string): boolean {
  for (const l of below) {
    const t = l.trim()
    if (t.startsWith(marks)) return !/^(`{3,}|~{3,})\w/.test(t)
  }
  return false
}
