/**
 * A note's minimap (as in a code editor): the document drawn small beside the text, the visible part as a slider
 * over it. A document taller than the map scrolls in it along with the view (the slider then moves through the
 * map's whole height). Pure geometry — the editor's heights in, the map's places out.
 */

/** Document px → map px. */
export const MINIMAP_SCALE = 0.1
/** The map's inner margin at its left and right (px). */
export const MINIMAP_PAD = 6

/** What a line of the map is drawn as. */
export const MINIMAP_LINE_KINDS = ['text', 'heading', 'code'] as const
export type MinimapLineKind = (typeof MINIMAP_LINE_KINDS)[number]

export interface MinimapGeometry {
  /** The document's height (px). */
  docH: number
  /** The visible part's height (px). */
  viewH: number
  /** The visible part's top in document px (negative — what is above the text is in sight: the note's title). */
  viewTop: number
  /** The map's height (px). */
  mapH: number
  scale: number
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** How far the drawn document is scrolled up in the map (0 — it fits). */
export function mapOffset(g: MinimapGeometry): number {
  const over = g.docH * g.scale - g.mapH
  const span = g.docH - g.viewH
  if (over <= 0 || span <= 0) return 0
  return clamp(g.viewTop / span, 0, 1) * over
}

/** The slider (the visible part) in the map. */
export function sliderOf(g: MinimapGeometry): { top: number; height: number } {
  return { top: g.viewTop * g.scale - mapOffset(g), height: Math.min(g.mapH, g.viewH * g.scale) }
}

/** The view's top (document px) that puts the slider's top at `top` (map px) — the inverse of sliderOf. */
export function viewTopForSlider(top: number, g: MinimapGeometry): number {
  if (g.docH * g.scale - g.mapH <= 0) return top / g.scale
  const room = g.mapH - Math.min(g.mapH, g.viewH * g.scale)
  return room > 0 ? clamp(top / room, 0, 1) * Math.max(0, g.docH - g.viewH) : 0
}

/** A run of non-blank characters of a line: its row (a long line wraps), its first column and length. */
export interface TextRun {
  row: number
  col: number
  len: number
}
const TAB_COLS = 4

/**
 * A line's words as runs, wrapped at `cols` the way the editor wraps (a word that does not fit goes to the next
 * row; one longer than a row is cut). `rows` — how many rows the line takes (an empty one — one).
 */
export function textRuns(text: string, cols: number): { runs: TextRun[]; rows: number } {
  const width = Math.max(1, Math.floor(cols))
  const runs: TextRun[] = []
  let row = 0
  let col = 0
  for (const m of text.matchAll(/(\s+)|(\S+)/g)) {
    if (m[1]) {
      for (const ch of m[1]) col += ch === '\t' ? TAB_COLS : 1
      continue
    }
    let len = m[2].length
    if (col > 0 && col + len > width) {
      row++
      col = 0
    }
    while (len > 0) {
      if (col >= width) {
        row++
        col = 0
      }
      const take = Math.min(len, width - col)
      runs.push({ row, col, len: take })
      len -= take
      col += take
    }
  }
  return { runs, rows: row + 1 }
}

/** What a line is drawn as: a heading, code (inside a fenced block), else text. */
export function minimapLineKind(text: string, inCode: boolean): MinimapLineKind {
  if (inCode) return 'code'
  return /^#{1,6}\s/.test(text) ? 'heading' : 'text'
}
