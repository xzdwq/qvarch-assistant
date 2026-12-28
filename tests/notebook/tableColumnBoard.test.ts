import { describe, expect, it } from 'vitest'
import { boardOf, lanesWithCard, lanesWithLane } from '../../src/notebook/blocks/table/modelBoards'
import { moveCell } from '../../src/notebook/blocks/table/modelColumnBoard'
import { mergeCells, setStampColumn, type TableModel } from './tableTestKit'

/** A table of one-letter cells, a row a word (`_` — an empty cell). */
const make = (...rows: string[]): TableModel => {
  const cells = rows.map((r) => [...r].map((x) => (x === '_' ? '' : x)))
  return { head: cells[0].map((_, c) => `h${c}`), rows: cells, align: cells[0].map(() => undefined) }
}
const words = (t: TableModel) => t.rows.map((r) => r.map((x) => x || '_').join(''))
const board = boardOf('columns')
const shown = (t: TableModel) => board.lanes(t).map((l) => l.cards.map((c) => c.lines[0].title).join(''))

describe('a board of the table’s columns', () => {
  it('a lane per column, a card per filled cell; the rows’ dates are not lanes', () => {
    const t = make('ax', '_y', 'b_')
    setStampColumn(t, 'created', true)
    expect(shown(t)).toEqual(['ab', 'xy'])
  })
  it('up and down in a lane: the texts change places, the empty cells and the other columns stay', () => {
    const t = make('ax', '_y', 'bz', 'c_')
    moveCell(t, { r: 3, c: 0 }, 0, { row: 0, side: 'before' })
    expect(words(t)).toEqual(['cx', '_y', 'az', 'b_'])
    moveCell(t, { r: 0, c: 0 }, 0)
    expect(words(t)).toEqual(['ax', '_y', 'bz', 'c_'])
  })
  it('to another lane: its own row when it is free there; the cell left is empty', () => {
    const t = make('ax', 'b_', 'cy')
    moveCell(t, { r: 1, c: 0 }, 1, { row: 0, side: 'after' })
    expect(words(t)).toEqual(['ax', '_b', 'cy'])
  })
  it('no free cell at the place: the texts move to the nearest one — down, else up, else a new row', () => {
    const down = make('ax', 'by', 'c_')
    moveCell(down, { r: 2, c: 0 }, 1, { row: 0, side: 'before' })
    expect(words(down)).toEqual(['ac', 'bx', '_y'])
    const up = make('a_', 'bx', 'cy')
    moveCell(up, { r: 0, c: 0 }, 1)
    expect(words(up)).toEqual(['_x', 'by', 'ca'])
    const full = make('ax', 'by')
    moveCell(full, { r: 0, c: 0 }, 1, { row: 0, side: 'after' })
    expect(words(full)).toEqual(['_x', 'ba', '_y'])
  })
  it('what is shown while dragged is what comes of it', () => {
    const table = () => make('axp', 'by_', '_zq', 'c__')
    for (const { id } of board.lanes(table()).flatMap((l) => l.cards))
      for (const lane of board.lanes(table()))
        for (const beside of [undefined, ...lane.cards.filter((c) => c.id !== id).flatMap((c) => (['before', 'after'] as const).map((side) => ({ card: c.id, side })))]) {
          const t = table()
          const spot = { lane: lane.id, beside }
          const seen = lanesWithCard(board.lanes(t), id, spot).map((l) => l.cards.map((c) => c.lines[0].title).join(''))
          board.moveCard(t, id, spot)
          expect(shown(t)).toEqual(seen)
        }
  })
  it('merged cells stay: one card, its text moved; a hidden column’s text does not leave it', () => {
    const t = make('ax', '__', 'by')
    mergeCells(t, 0, 0, 1, 0)
    expect(shown(t)).toEqual(['ab', 'xy'])
    moveCell(t, { r: 2, c: 0 }, 0, { row: 0, side: 'before' })
    expect(words(t)).toEqual(['bx', '__', 'ay'])
    expect(t.merges).toEqual([{ r: 0, c: 0, rs: 2, cs: 1 }])
    t.hidden = [true, false]
    expect([board.accepts(t, '0:0', '1'), board.accepts(t, '0:0', '0')]).toEqual([false, true])
    moveCell(t, { r: 0, c: 0 }, 1)
    expect(words(t)).toEqual(['bx', '__', 'ay'])
  })
  it('lanes moved with their columns, put before the rows’ dates, taken away; cards added and typed', () => {
    const t = make('ax', 'b_')
    setStampColumn(t, 'updated', true)
    const spot = { beside: '0', side: 'before' as const }
    expect(lanesWithLane(board.lanes(t), '1', spot).map((l) => l.id)).toEqual(['1', '0'])
    board.moveLane(t, '1', spot)
    expect(t.head).toEqual(['h1', 'h0', 'Обновлено'])
    board.addLane(t, 'Новый')
    expect(t.head).toEqual(['h1', 'h0', 'Новый', 'Обновлено'])
    board.addCard(t, '0', 'y')
    board.addCard(t, '0', 'z')
    expect(shown(t)).toEqual(['xyz', 'ab', ''])
    board.removeLane(t, '2')
    expect(t.head).toEqual(['h1', 'h0', 'Обновлено'])
  })
})
