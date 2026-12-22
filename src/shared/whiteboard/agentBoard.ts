import { IMAGE_REL } from '../vault'
import { DEFAULT_INK, isLineKind, itemId, SHAPES, type Board, type BoardItem, type ShapeItem, type ShapeKind, type TextItem } from './model'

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
/** A text's box, as near as can be told without measuring it (the board measures it again when it is edited). */
const textBox = (text: string, size: number) => {
  const lines = text.split('\n')
  return { w: Math.max(...lines.map((l) => l.length)) * size * 0.56 + 4, h: lines.length * size * 1.3 }
}
const r1 = (n: number) => Math.round(n * 10) / 10

/** A text item at x, y. */
function textItem(text: string, x: number, y: number, size: number, color: string): TextItem {
  return { id: itemId(), type: 'text', x: r1(x), y: r1(y), text, size, color, ...textBox(text, size) }
}

/** Each ask, by what it is: the items it makes (an error — said back, nothing drawn). */
const MAKERS: ReadonlyArray<{ is: (a: DrawAsk) => boolean; make: (a: DrawAsk) => BoardItem[] }> = [
  {
    is: (a) => !!a.image,
    make: (a) => {
      if (!IMAGE_REL.test(a.image!)) throw new Error(`Картинка доски — файл хранилища .images/… (media_add), а не «${a.image}»`)
      return [{ id: itemId(), type: 'image', x: r1(a.x), y: r1(a.y), w: a.w ?? 320, h: a.h ?? 240, src: a.image! }]
    },
  },
  {
    is: (a) => !!a.shape,
    make: (a) => {
      if (!SHAPE_KINDS.has(a.shape!)) throw new Error(`Нет фигуры «${a.shape}». Есть: ${SHAPES_SAID}`)
      const kind = a.shape as ShapeKind
      const line = isLineKind(kind)
      if (line && !a.to) throw new Error(`${kind}: нужен конец to: [x, y]`)
      const w = line ? a.to![0] - a.x : (a.w ?? BOX.w)
      const h = line ? a.to![1] - a.y : (a.h ?? BOX.h)
      const color = a.color ?? DEFAULT_INK
      const shape: ShapeItem = { id: itemId(), type: 'shape', kind, x: r1(a.x), y: r1(a.y), w: r1(w), h: r1(h), color, width: 2, ...(a.fill && !line ? { fill: a.fill } : {}), ...(a.dash ? { dash: true } : {}) }
      if (!a.text?.trim()) return [shape]
      // (a label: centred in the box; on a line — over its middle)
      const size = a.size ?? TEXT_SIZE
      const t = textBox(a.text, size)
      return [shape, textItem(a.text, a.x + w / 2 - t.w / 2, a.y + h / 2 - t.h / 2, size, color)]
    },
  },
  {
    is: (a) => !!a.text?.trim(),
    make: (a) => [textItem(a.text!, a.x, a.y, a.size ?? TEXT_SIZE, a.color ?? DEFAULT_INK)],
  },
]

/** The asks drawn on the board: the new board and the ids made, an ask each (all or nothing: one wrong — an error). */
export function drawOnBoard(board: Board, asks: readonly DrawAsk[]): { board: Board; ids: string[][] } {
  const made = asks.map((a, i) => {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) throw new Error(`Элемент ${i + 1}: нужны числа x и y`)
    const maker = MAKERS.find((m) => m.is(a))
    if (!maker) throw new Error(`Элемент ${i + 1}: нужно shape, text или image`)
    return maker.make(a)
  })
  // (pictures under everything else, as the board keeps them)
  const items = made.flat()
  const pictures = items.filter((i) => i.type === 'image')
  return { board: { ...board, items: [...pictures, ...board.items, ...items.filter((i) => i.type !== 'image')] }, ids: made.map((list) => list.map((i) => i.id)) }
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

/** What is on the board, a line an item; its extent (where to draw next — right of it or under it). */
export function boardText(board: Board): string {
  const ink = board.items.filter((i) => i.type === 'ink').length
  const lines = board.items.flatMap((i) => (i.type === 'ink' ? [] : [(SAID[i.type] as (x: BoardItem) => string)(i)]))
  const ext = extentOf(board)
  return [
    lines.length || ink ? `Элементов: ${board.items.length}${ink ? ` (штрихов от руки: ${ink})` : ''}` : 'Доска пуста',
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
