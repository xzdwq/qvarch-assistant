import { BlockType, type BlockInfo, type EditorView } from '@codemirror/view'
import { mapOffset, MINIMAP_PAD, minimapLineKind, sliderOf, textRuns, type MinimapGeometry, type MinimapLineKind } from '@shared/notebook/minimap'
import { cssColor } from '@renderer/lib/cssColor'
import { codeFencesField } from '../codeBlocks'

/**
 * The note's minimap painted from the editor's own heights: each line's words as small bars (wrapped as the editor
 * wraps them), headings and code in their colours, components and what is drawn inside a line (a card, a picture)
 * as boxes; the visible part — the slider over it. Only what falls into the map is painted.
 */

/** The theme's colours of the map (styles/colors/notebook.css). */
const LINE_COLOR: Record<MinimapLineKind, `--${string}`> = { text: '--editor-minimap-text', heading: '--editor-minimap-heading', code: '--editor-minimap-code' }
const CODE_BG = '--editor-minimap-code-bg'
const BOX = '--editor-minimap-block'
const SLIDER = '--editor-minimap-slider'
const SLIDER_HOT = '--editor-minimap-slider-hot'
/** A bar's height as a share of its row (a heading — thicker). */
const BAR = { text: 0.5, heading: 0.75, code: 0.5 } satisfies Record<MinimapLineKind, number>

/** Paints the map (`w`×`h` CSS px) for the view in `g`; `hot` — the pointer is over it (the slider shows stronger). */
export function paintMinimap(c: HTMLCanvasElement, view: EditorView, g: MinimapGeometry, w: number, h: number, hot: boolean): void {
  const d = devicePixelRatio
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
    c.width = Math.round(w * d)
    c.height = Math.round(h * d)
  }
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const k = g.scale
  const off = mapOffset(g)
  const doc = view.state.doc
  const charW = view.defaultCharacterWidth
  const lineH = view.defaultLineHeight
  const cols = Math.max(20, Math.floor(view.contentDOM.clientWidth / charW))
  const fences = view.state.field(codeFencesField, false) ?? []
  const inCode = (pos: number) => fences.some((b) => pos >= b.from && pos <= b.to)
  const colors = { text: cssColor(LINE_COLOR.text), heading: cssColor(LINE_COLOR.heading), code: cssColor(LINE_COLOR.code) }
  const codeBg = cssColor(CODE_BG)
  const box = cssColor(BOX)
  const inner = w - 2 * MINIMAP_PAD

  const paintBox = (top: number, height: number) => {
    ctx.fillStyle = box
    ctx.fillRect(MINIMAP_PAD, top * k - off + 0.5, inner, Math.max(1, height * k - 1))
  }
  const paintLine = (b: BlockInfo) => {
    const line = doc.lineAt(b.from)
    const text = line.text.slice(0, Math.min(line.to, b.to) - line.from)
    const kind = minimapLineKind(text, inCode(b.from))
    const { runs, rows } = textRuns(text, cols)
    // a heading's rows are as tall as its font; any other line's extra height is something drawn in it
    const rowH = kind === 'heading' ? b.height / rows : lineH
    const y = b.top * k - off
    if (kind === 'code') {
      ctx.fillStyle = codeBg
      ctx.fillRect(MINIMAP_PAD, y, inner, Math.max(1, b.height * k))
    }
    ctx.fillStyle = colors[kind]
    const barH = Math.max(1, rowH * k * BAR[kind])
    for (const r of runs) {
      const x = MINIMAP_PAD + r.col * charW * k
      if (x >= w - MINIMAP_PAD) continue
      ctx.fillRect(x, y + r.row * rowH * k + (rowH * k - barH) / 2, Math.min(r.len * charW * k, w - MINIMAP_PAD - x), barH)
    }
    const rest = b.height - rows * rowH
    if (rest > lineH * 0.9) paintBox(b.top + rows * rowH, rest)
  }
  const paintBlock = (b: BlockInfo) => (b.type === BlockType.Text ? paintLine(b) : paintBox(b.top, b.height))

  // from the line at the map's top to the one past its bottom
  const bottom = (off + h) / k
  let b = view.lineBlockAtHeight(Math.max(0, off / k))
  for (;;) {
    for (const part of Array.isArray(b.type) ? b.type : [b]) paintBlock(part)
    if (b.to >= doc.length || b.bottom > bottom) break
    b = view.lineBlockAt(b.to + 1)
  }

  const s = sliderOf(g)
  ctx.fillStyle = cssColor(hot ? SLIDER_HOT : SLIDER)
  ctx.fillRect(0, s.top, w, s.height)
}
