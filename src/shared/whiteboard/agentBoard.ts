import { IMAGE_REL } from '../vault'
import { DEFAULT_INK, isDarkPaper, isLineKind, itemId, SHAPES, type Board, type BoardItem, type ShapeItem, type ShapeKind, type TextItem } from './model'

/**
 * A board as an AI agent reads and draws it: what is on it in a line each (the ink as strokes counted — it is the
 * person's drawing), and what it asks to add — shapes (with a label inside), lines and arrows from a point to a point,
 * text, pictures of the vault — made into the board's items.
 */

/** What an agent asks to put on a board: one of these, at x, y (the board's units). */
export interface DrawAsk {
  /** A shape (its kind) — or text alone (`text` with no shape), or a picture (`image`). */
  shape?: string
  text?: string
  image?: string
  x: number
  y: number
  w?: number
  h?: number
  /** A line / an arrow: its other end. */
  to?: readonly [number, number]
  color?: string
  fill?: string
  dash?: boolean
  size?: number
}

const SHAPE_KINDS: ReadonlySet<string> = new Set(SHAPES.map((s) => s.kind))
/** The shapes as the agent is told of them. */
export const SHAPES_SAID = SHAPES.map((s) => `${s.kind} (${s.label.toLowerCase()})`).join(', ')
const TEXT_SIZE = 20
const BOX = { w: 160, h: 80 }
/** The room a label keeps from its shape's edge. */
const LABEL_PAD = 8
/** A text's box, as near as can be told without measuring it (the board measures it again when it is edited). */
const textBox = (text: string, size: number) => {
  const lines = text.split('\n')
  return { w: Math.max(...lines.map((l) => l.length)) * size * 0.56 + 4, h: lines.length * size * 1.3 }
}
const r1 = (n: number) => Math.round(n * 10) / 10

/**
 * What the window knows of drawing on this board: a text's real box (the board's font) and the ink that shows on its
 * paper (light on a dark one). Without the window — an estimate and the file's default ink.
 */
export interface BoardLook {
  measure: (text: string, size: number) => { w: number; h: number }
  ink: string
}
const ESTIMATED: BoardLook = { measure: textBox, ink: DEFAULT_INK }
/** The texts of the asks (labels and texts alone) at the size each is drawn — what the window measures. */
export const textsOf = (asks: readonly DrawAsk[]): Array<{ text: string; size: number }> =>
  asks.filter((a) => !a.image && a.text?.trim()).map((a) => ({ text: a.text!, size: a.size ?? TEXT_SIZE }))

/** Where a shape's label stands: the part of its box it fits in, below it, or over a line's middle (none). */
const textAreaOf = (kind: ShapeKind): readonly [number, number] | 'below' | undefined => {
  const s = SHAPES.find((x) => x.kind === kind)
  return s && 'text' in s ? s.text : undefined
}

/** A text item at x, y, of its box. */
function textItem(text: string, x: number, y: number, size: number, color: string, box: { w: number; h: number }): TextItem {
  return { id: itemId(), type: 'text', x: r1(x), y: r1(y), text, size, color, w: box.w, h: box.h }
}

/** An ask's items; `tight` — its label does not fit its shape (said back: the size it needs). */
interface Made {
  items: BoardItem[]
  tight?: string
}

/** A shape's label: centred in the part of its box it stands in (below an actor; over a line's middle), checked to fit. */
function labelOf(a: DrawAsk, kind: ShapeKind, w: number, h: number, color: string, look: BoardLook): Made {
  const size = a.size ?? TEXT_SIZE
  const t = look.measure(a.text!, size)
  const area = textAreaOf(kind)
  if (area === 'below') return { items: [textItem(a.text!, a.x + w / 2 - t.w / 2, a.y + h + LABEL_PAD, size, color, t)] }
  const item = textItem(a.text!, a.x + w / 2 - t.w / 2, a.y + h / 2 - t.h / 2, size, color, t)
  if (!area) return { items: [item] }
  const [fw, fh] = area
  if (t.w <= w * fw - 2 * LABEL_PAD && t.h <= h * fh - 2 * LABEL_PAD) return { items: [item] }
  const need = { w: Math.max(w, Math.ceil((t.w + 2 * LABEL_PAD) / fw)), h: Math.max(h, Math.ceil((t.h + 2 * LABEL_PAD) / fh)) }
  const said = a.text!.replace(/\s+/g, ' ').slice(0, 30)
  return { items: [item], tight: `${kind} ${r1(w)}×${r1(h)}: подпись «${said}» не помещается — нужно не меньше ${need.w}×${need.h} (или текст короче, size меньше)` }
}

/** Each ask, by what it is: the items it makes (an error — said back, nothing drawn). */
const MAKERS: ReadonlyArray<{ is: (a: DrawAsk) => boolean; make: (a: DrawAsk, look: BoardLook) => Made }> = [
  {
    is: (a) => !!a.image,
    make: (a) => {
      if (!IMAGE_REL.test(a.image!)) throw new Error(`Картинка доски — файл хранилища .images/… (media_add), а не «${a.image}»`)
      return { items: [{ id: itemId(), type: 'image', x: r1(a.x), y: r1(a.y), w: a.w ?? 320, h: a.h ?? 240, src: a.image! }] }
    },
  },
  {
    is: (a) => !!a.shape,
    make: (a, look) => {
      if (!SHAPE_KINDS.has(a.shape!)) throw new Error(`Нет фигуры «${a.shape}». Есть: ${SHAPES_SAID}`)
      const kind = a.shape as ShapeKind
      const line = isLineKind(kind)
      if (line && !a.to) throw new Error(`${kind}: нужен конец to: [x, y]`)
      const w = line ? a.to![0] - a.x : (a.w ?? BOX.w)
      const h = line ? a.to![1] - a.y : (a.h ?? BOX.h)
      const color = a.color ?? look.ink
      const shape: ShapeItem = { id: itemId(), type: 'shape', kind, x: r1(a.x), y: r1(a.y), w: r1(w), h: r1(h), color, width: 2, ...(a.fill && !line ? { fill: a.fill } : {}), ...(a.dash ? { dash: true } : {}) }
      if (!a.text?.trim()) return { items: [shape] }
      const label = labelOf(a, kind, w, h, color, look)
      return { items: [shape, ...label.items], tight: label.tight }
    },
  },
  {
    is: (a) => !!a.text?.trim(),
    make: (a, look) => {
      const size = a.size ?? TEXT_SIZE
      return { items: [textItem(a.text!, a.x, a.y, size, a.color ?? look.ink, look.measure(a.text!, size))] }
    },
  },
]

/**
 * The asks drawn on the board: the new board, the ids made (an ask each) and the labels that do not fit their shapes
 * (`tight`, «N. …» by the ask's number). All or nothing: one wrong ask — an error.
 */
export function drawOnBoard(board: Board, asks: readonly DrawAsk[], look: BoardLook = ESTIMATED): { board: Board; ids: string[][]; tight: string[] } {
  const made = asks.map((a, i) => {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) throw new Error(`Элемент ${i + 1}: нужны числа x и y`)
    const maker = MAKERS.find((m) => m.is(a))
    if (!maker) throw new Error(`Элемент ${i + 1}: нужно shape, text или image`)
    return maker.make(a, look)
  })
  // (pictures under everything else, as the board keeps them)
  const items = made.flatMap((m) => m.items)
  const pictures = items.filter((i) => i.type === 'image')
  return {
    board: { ...board, items: [...pictures, ...board.items, ...items.filter((i) => i.type !== 'image')] },
    ids: made.map((m) => m.items.map((i) => i.id)),
    tight: made.flatMap((m, i) => (m.tight ? [`${i + 1}. ${m.tight}`] : [])),
  }
}

/** The board without these items; the ids not found. */
export function eraseFromBoard(board: Board, ids: readonly string[]): { board: Board; missing: string[] } {
  const gone = new Set(ids)
  const have = new Set(board.items.map((i) => i.id))
  return { board: { ...board, items: board.items.filter((i) => !gone.has(i.id)) }, missing: ids.filter((id) => !have.has(id)) }
}

/** An item in a line (ink — not listed: counted). */
const SAID: { [K in Exclude<BoardItem['type'], 'ink'>]: (i: Extract<BoardItem, { type: K }>) => string } = {
  shape: (s) => `${s.id} · ${s.kind} ${isLineKind(s.kind) ? `от ${r1(s.x)},${r1(s.y)} до ${r1(s.x + s.w)},${r1(s.y + s.h)}` : `${r1(s.x)},${r1(s.y)} ${r1(s.w)}×${r1(s.h)}`} · ${s.color}${s.fill ? ` заливка ${s.fill}` : ''}`,
  text: (t) => `${t.id} · текст «${t.text.replace(/\n/g, ' ⏎ ')}» ${r1(t.x)},${r1(t.y)} размер ${t.size}`,
  image: (im) => `${im.id} · картинка ${im.src} ${r1(im.x)},${r1(im.y)} ${r1(im.w)}×${r1(im.h)}`,
}

/** The board's paper as the agent is told of it: on a dark one — light lines and text, dark fills (or none). */
export const paperSaid = (board: Board) =>
  isDarkPaper(board.bg.color)
    ? `Бумага тёмная (${board.bg.color}): линии и текст — светлые (без color так и рисуется), заливка — тёмная или без неё`
    : `Бумага светлая (${board.bg.color})`

/** What is on the board, a line an item; its paper; its extent (where to draw next — right of it or under it). */
export function boardText(board: Board): string {
  const ink = board.items.filter((i) => i.type === 'ink').length
  const lines = board.items.flatMap((i) => (i.type === 'ink' ? [] : [(SAID[i.type] as (x: BoardItem) => string)(i)]))
  const ext = extentOf(board)
  return [
    lines.length || ink ? `Элементов: ${board.items.length}${ink ? ` (штрихов от руки: ${ink})` : ''}` : 'Доска пуста',
    paperSaid(board),
    ext ? `Занято: x ${r1(ext.x0)}…${r1(ext.x1)}, y ${r1(ext.y0)}…${r1(ext.y1)}` : '',
    ...lines,
  ]
    .filter(Boolean)
    .join('\n')
}

/** The box everything on the board is in (none — empty). */
function extentOf(board: Board): { x0: number; y0: number; x1: number; y1: number } | undefined {
  const boxes = board.items.map((i) => {
    if (i.type === 'ink') {
      const xs = i.pts.filter((_, k) => k % 3 === 0)
      const ys = i.pts.filter((_, k) => k % 3 === 1)
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
    }
    return { x0: Math.min(i.x, i.x + i.w), y0: Math.min(i.y, i.y + i.h), x1: Math.max(i.x, i.x + i.w), y1: Math.max(i.y, i.y + i.h) }
  })
  if (!boxes.length) return undefined
  return { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) }
}
