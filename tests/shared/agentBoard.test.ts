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
    expect(boardText(newBoard())).toBe('Доска пуста')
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
