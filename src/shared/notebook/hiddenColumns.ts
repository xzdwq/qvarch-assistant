/**
 * Hidden columns of a note's table (`hide=1,3` in its settings comment): the note's text as the AI reads it has their
 * cells masked, the heads kept; written back over what was read, the cells left masked get their real text again.
 */

const META = /^<!--\s*qa:table\s([^>]*)-->\s*$/
const HIDE = /(?:^|\s)hide=([\d,]+)(?=\s|$)/
const ROW = /^\s*\|.*\|\s*$/

/** `hide=` read: the columns (none hidden — an empty list). */
export const parseHiddenColumns = (s: string): number[] => [...new Set(s.split(',').filter(Boolean).map(Number))].filter(Number.isInteger).sort((a, b) => a - b)

/** A table with hidden columns: the lines of its rows (the head and the line under it left out). */
interface HiddenTable {
  cols: number[]
  from: number
  to: number
}
function hiddenTables(lines: readonly string[]): HiddenTable[] {
  const out: HiddenTable[] = []
  for (let i = 0; i < lines.length; i++) {
    const cols = parseHiddenColumns(HIDE.exec(META.exec(lines[i])?.[1] ?? '')?.[1] ?? '')
    if (!cols.length) continue
    const from = i + 3
    let to = from
    while (to < lines.length && ROW.test(lines[to])) to++
    if (to > from) out.push({ cols, from, to })
    i = to - 1
  }
  return out
}

/** A row taken apart by its pipes (`\|` — a pipe of a cell's own): the cells as written, the line's edges kept. */
function cellsOf(line: string): string[] {
  const parts: string[] = ['']
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') parts[parts.length - 1] += line.slice(i, ++i + 1)
    else if (line[i] === '|') parts.push('')
    else parts[parts.length - 1] += line[i]
  }
  return parts
}
/** (the text before the first pipe is not a cell) */
const at = (c: number) => c + 1
const withCell = (parts: string[], c: number, text: string) => void (parts[at(c)] = ` ${text} `)
const cellIn = (parts: readonly string[], c: number) => (at(c) < parts.length - 1 ? parts[at(c)].trim() : '')

function maskRow(line: string, cols: readonly number[], mark: string): string {
  const parts = cellsOf(line)
  for (const c of cols) if (cellIn(parts, c)) withCell(parts, c, mark)
  return parts.join('|')
}

/** The text with the hidden columns' cells masked (an empty cell stays empty); every line stays in its place. */
export function maskHiddenColumns(text: string, mark: string): string {
  if (!text.includes('qa:table')) return text
  const lines = text.split('\n')
  for (const t of hiddenTables(lines)) for (let i = t.from; i < t.to; i++) lines[i] = maskRow(lines[i], t.cols, mark)
  return lines.join('\n')
}

/** A row of the text before: what is seen of it, and its hidden cells' real text, by column. */
interface RealRow {
  seen: string[]
  hidden: Map<number, string>
}
const seenOf = (parts: readonly string[], cols: readonly number[]) => parts.slice(1, -1).flatMap((p, c) => (cols.includes(c) ? [] : [p.trim()]))
/** How alike two rows are by what is seen of them (1 — the same). */
function likeness(a: readonly string[], b: readonly string[]): number {
  if (a.length === b.length && a.every((x, i) => x === b[i])) return 1
  const same = a.filter((x) => x && b.includes(x)).length
  return same / (Math.max(a.length, b.length) + 1)
}

/**
 * The masked cells of `after` with their real text again: each row's from the row of `before` it was read as — the
 * same one, or (its seen cells edited) the likest one left, or the one that stood in its place, or the only one left.
 */
export function restoreHiddenColumns(before: string, after: string, mark: string): string {
  if (!before.includes('qa:table') || !after.includes(mark)) return after
  const was = before.split('\n')
  const real = hiddenTables(was).map((t) =>
    was.slice(t.from, t.to).map((l): RealRow => {
      const parts = cellsOf(l)
      return { seen: seenOf(parts, t.cols), hidden: new Map(t.cols.map((c) => [c, cellIn(parts, c)])) }
    }),
  )
  const lines = after.split('\n')
  hiddenTables(lines).forEach((t, n) => {
    const masked: Array<{ line: number; parts: string[]; seen: string[] }> = []
    const settled: string[][] = []
    for (let i = t.from; i < t.to; i++) {
      const parts = cellsOf(lines[i])
      const seen = seenOf(parts, t.cols)
      if (t.cols.some((c) => cellIn(parts, c) === mark)) masked.push({ line: i, parts, seen })
      else settled.push(seen)
    }
    // (a row with nothing hidden, or given new values, has nothing to pass to another)
    const left = new Set((real[n] ?? []).filter((r) => [...r.hidden.values()].some(Boolean) && !settled.some((s) => likeness(r.seen, s) === 1)))
    const give = (m: (typeof masked)[number], r: RealRow): void => {
      left.delete(r)
      for (const c of t.cols) if (cellIn(m.parts, c) === mark && r.hidden.get(c)) withCell(m.parts, c, r.hidden.get(c)!)
      lines[m.line] = m.parts.join('|')
    }
    // (the rows left as they were first: an edited one never takes theirs)
    const edited = masked.filter((m) => {
      const same = [...left].find((r) => likeness(r.seen, m.seen) === 1)
      if (same) give(m, same)
      return !same
    })
    const unknown = edited.filter((m) => {
      const likest = [...left].map((r) => ({ r, by: likeness(r.seen, m.seen) })).sort((a, b) => b.by - a.by)[0]
      const inPlace = real[n]?.[m.line - t.from]
      const from = likest?.by ? likest.r : inPlace && left.has(inPlace) ? inPlace : undefined
      if (from) give(m, from)
      return !from
    })
    if (unknown.length === 1 && left.size === 1) give(unknown[0], [...left][0])
  })
  return lines.join('\n')
}
