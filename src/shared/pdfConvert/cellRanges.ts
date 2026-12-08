/** A1-style cell ranges: read, normalised as Excel keeps print areas, «does the print area leave filled cells out». */

const CELL = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/

/** A range's box (columns and rows from 1). */
export interface CellBox {
  c1: number
  r1: number
  c2: number
  r2: number
}

const column = (letters: string): number => [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)

/** The cells of one range «A1:J40» (one cell — 1×1); not a range — an error that says how to write it. */
export function cellBox(range: string): CellBox {
  const [first, last = first] = range.trim().split(':')
  const a = CELL.exec(first.trim())
  const b = CELL.exec(last.trim())
  if (!a || !b || range.split(':').length > 2) throw new Error(`Диапазон «${range.trim()}» — в формате A1:J40`)
  const [c1, r1, c2, r2] = [column(a[1]), Number(a[2]), column(b[1]), Number(b[2])]
  return { c1: Math.min(c1, c2), r1: Math.min(r1, r2), c2: Math.max(c1, c2), r2: Math.max(r1, r2) }
}

/** The ranges of an area: several are split by commas («A1:B9,D1:E9»). */
export const areaParts = (area: string): string[] => area.split(',').map((p) => p.trim()).filter(Boolean)

/** One range as Excel keeps it: «a1:j40» → «$A$1:$J$40» (checked first). */
export function normalizeRange(range: string): string {
  cellBox(range)
  const parts = range.trim().split(':')
  return parts.map((p) => p.trim().replace(CELL, (_m, c: string, r: string) => `$${c.toUpperCase()}$${r}`)).join(':')
}

/** Filled cells lie outside the print area (several ranges: their bounding box)? Unreadable — not said. */
export function isClipped(printArea: string, usedRange: string): boolean {
  try {
    const areas = areaParts(printArea).map(cellBox)
    const used = cellBox(usedRange)
    if (!areas.length) return false
    const left = Math.min(...areas.map((a) => a.c1))
    const top = Math.min(...areas.map((a) => a.r1))
    const right = Math.max(...areas.map((a) => a.c2))
    const bottom = Math.max(...areas.map((a) => a.r2))
    return used.c1 < left || used.r1 < top || used.c2 > right || used.r2 > bottom
  } catch {
    return false
  }
}
