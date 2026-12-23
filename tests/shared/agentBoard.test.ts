import { describe, expect, it } from 'vitest'
import { newBoard, parseBoard, serializeBoard } from '../../src/shared/whiteboard'
import { boardText, drawOnBoard, eraseFromBoard } from '../../src/shared/whiteboard/agentBoard'
import { dataUrlBytes, imageType, mediaOf } from '../../src/shared/mediaSniff'

describe('a board as the agent draws it', () => {
  it('a shape with a label: the shape and its text centred in it; saved and read back as the board keeps them', () => {
    const { board, ids } = drawOnBoard(newBoard(), [{ shape: 'rect', text: 'API', x: 0, y: 0, w: 200, h: 100 }])
    expect(ids[0]).toHaveLength(2)
    const [shape, label] = board.items
    expect(shape).toMatchObject({ type: 'shape', kind: 'rect', x: 0, y: 0, w: 200, h: 100 })
    expect(label.type).toBe('text')
    if (label.type === 'text') expect(Math.abs(label.x + label.w / 2 - 100)).toBeLessThan(1)
    expect(parseBoard(serializeBoard(board)).items).toHaveLength(2)
  })
  it('an arrow from a point to a point; an arrow without its end — said, nothing drawn', () => {
    const { board } = drawOnBoard(newBoard(), [{ shape: 'arrow', x: 10, y: 20, to: [110, 20] }])
    expect(board.items[0]).toMatchObject({ kind: 'arrow', x: 10, y: 20, w: 100, h: 0 })
    expect(() => drawOnBoard(newBoard(), [{ shape: 'arrow', x: 0, y: 0 }])).toThrow(/to/)
  })
  it('all or nothing: an unknown shape or a picture outside the vault fails the whole ask', () => {
    expect(() => drawOnBoard(newBoard(), [{ text: 'ok', x: 0, y: 0 }, { shape: 'star', x: 0, y: 0 }])).toThrow(/Нет фигуры «star»/)
    expect(() => drawOnBoard(newBoard(), [{ image: 'C:/x.png', x: 0, y: 0 }])).toThrow(/media_add/)
  })
  it('a picture goes under the rest, as the board keeps pictures', () => {
    const drawn = drawOnBoard(newBoard(), [{ text: 'над', x: 0, y: 0 }]).board
    const { board } = drawOnBoard(drawn, [{ image: '.images/2026-01-01-abc.png', x: 0, y: 0 }])
    expect(board.items.map((i) => i.type)).toEqual(['image', 'text'])
  })
  it('read: a line an item with its id; the hand-drawn strokes counted; the extent; erased by ids', () => {
    const { board, ids } = drawOnBoard(newBoard(), [{ shape: 'db', x: 0, y: 0 }, { text: 'Заметка', x: 300, y: 50 }])
    const withInk = { ...board, items: [...board.items, { id: 'ink1', type: 'ink' as const, pts: [0, 0, 0.5, 10, 10, 0.5], color: '#000', size: 4, opacity: 1, streamline: 0.5, smoothing: 0.5, thinning: 0.5, pen: false }] }
    const t = boardText(withInk)
    expect(t).toContain(`${ids[0][0]} · db 0,0 160×80`)
    expect(t).toContain('текст «Заметка»')
    expect(t).toContain('штрихов от руки: 1')
    expect(t).toMatch(/Занято: x 0…/)
    const r = eraseFromBoard(withInk, [ids[0][0], 'nope'])
    expect(r.board.items).toHaveLength(2)
    expect(r.missing).toEqual(['nope'])
    expect(boardText(newBoard())).toMatch(/^Доска пуста\nБумага светлая/)
  })
  it('on a dark paper: light ink by default (the window’s), the paper said; a colour asked — kept', () => {
    const dark = { ...newBoard(), bg: { ...newBoard().bg, color: '#1f2937' } }
    const look = { ink: '#f3f4f6', measure: (t: string, s: number) => ({ w: t.length * s * 0.5, h: s * 1.25 }) }
    const { board } = drawOnBoard(dark, [{ shape: 'rect', text: 'A', x: 0, y: 0 }, { text: 'B', x: 0, y: 200, color: '#ff0000' }], look)
    expect(board.items.map((i) => ('color' in i ? i.color : ''))).toEqual(['#f3f4f6', '#f3f4f6', '#ff0000'])
    expect(boardText(board)).toContain('Бумага тёмная (#1f2937)')
  })
  it('a label measured as the window measures it: fits — nothing said; too wide — the size its shape needs', () => {
    const look = { ink: '#111827', measure: (t: string) => ({ w: t.length * 10, h: 25 }) }
    expect(drawOnBoard(newBoard(), [{ shape: 'rect', text: 'короткая', x: 0, y: 0, w: 200, h: 80 }], look).tight).toEqual([])
    const r = drawOnBoard(newBoard(), [{ shape: 'arrow', x: 0, y: 0, to: [10, 0] }, { shape: 'hexagon', text: 'x'.repeat(30), x: 0, y: 0, w: 200, h: 80 }], look)
    // (a hexagon's label has 0.6 of its width: 300 + 16 → 527)
    expect(r.tight).toEqual([expect.stringMatching(/^2\. hexagon 200×80: подпись .* не меньше 527×80/)])
    const label = r.board.items.find((i) => i.type === 'text')!
    expect(label).toMatchObject({ w: 300, h: 25 })
  })
  it('an actor’s label stands under the figure, not over it', () => {
    const look = { ink: '#111827', measure: () => ({ w: 60, h: 25 }) }
    const { board, tight } = drawOnBoard(newBoard(), [{ shape: 'actor', text: 'Люди', x: 0, y: 0, w: 40, h: 80 }], look)
    expect(board.items[1]).toMatchObject({ type: 'text', x: -10, y: 88 })
    expect(tight).toEqual([])
  })
})

describe('a medium told by its bytes', () => {
  it('pictures and a WebM recording; anything else — none', () => {
    expect(mediaOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toEqual({ kind: 'image', ext: 'png' })
    expect(mediaOf(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0]))).toEqual({ kind: 'audio', ext: 'webm' })
    expect(imageType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBeUndefined()
    expect(mediaOf(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeUndefined()
  })
  it('a data: address read; another — none', () => {
    expect([...dataUrlBytes('data:image/png;base64,iVBORw==')!]).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(dataUrlBytes('https://x/y.png')).toBeUndefined()
  })
})
