/**
 * Fenced blocks (``` or ~~~, three and more): their opening line and their closing line. The one place that knows the
 * fence syntax — the notebook's scanners and the knowledge base's chunks go through here.
 */

/** An opening fence line: [1] the marker, [2] the language, [3] the rest of the info line. */
export const FENCE_OPEN = /^(`{3,}|~{3,})\s*([\w-]*)([^`]*)$/

/** The index of the line closing a fence opened with `marker` (searched from `from`); `lines.length` — never closed. */
export function findFenceClose(lines: readonly string[], from: number, marker: string): number {
  const close = new RegExp(`^${marker[0]}{${marker.length},}\\s*$`)
  let j = from
  while (j < lines.length && !close.test(lines[j])) j++
  return j
}

/** A fence line's marker, at any indent (inside a list item too). */
const FENCE_MARK = /^\s*(`{3,}|~{3,})/
/** The fenced blocks of a text as line indices: opening and closing (`lines.length` — never closed). */
export function fenceLinesOf(lines: readonly string[]): Array<{ open: number; close: number }> {
  const trimmed = lines.map((l) => l.trimStart())
  const out: Array<{ open: number; close: number }> = []
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE_MARK.exec(lines[i])
    if (!m) continue
    const close = findFenceClose(trimmed, i + 1, m[1])
    out.push({ open: i, close })
    i = close
  }
  return out
}
