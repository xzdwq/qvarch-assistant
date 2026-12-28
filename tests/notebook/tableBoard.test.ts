import { describe, expect, it } from 'vitest'
import { addLane, addToLane, cardLines, boardColumns, boardLanes, fillFromValue, importGrid, insertRowAt, isBlankTable, laneCards, mergeCells, moveCard, moveLane, parseTable, pasteGridInto, removeLane, setBoard, setStampColumn, sortRowsBy, stampColumn, tableHash, tableMd, tableValue, clearRange, writeCell, type TableModel } from './tableTestKit'

const make = (rows: string[][], types?: TableModel['types']): TableModel => ({ head: rows[0].map((_, i) => `h${i}`), rows: rows.map((r) => [...r]), align: rows[0].map(() => undefined), types })
const names = (t: TableModel) => t.rows.map((r) => r[0]).join('')

describe('a board over merged cells', () => {
  it('a card’s lines: a merged cell told once, the rows’ own dates not told', () => {
    const t = make([['a', 'todo', 'x'], ['b', '', ''], ['', 'done', '']], [undefined, 'select'])
    mergeCells(t, 0, 1, 1, 1)
    mergeCells(t, 0, 2, 1, 2)
    setStampColumn(t, 'created', true)
    expect(cardLines(t, 1, [0, 1])).toEqual([
      { titleCol: 0, title: 'a', facts: [{ c: 2, v: 'x' }] },
      { titleCol: 0, title: 'b', facts: [] },
    ])
    expect(cardLines(t, 1, [2])).toEqual([{ titleCol: 0, title: '', facts: [] }])
  })
  it('rows merged in the board’s column — one card, moved whole', () => {
    const t = make([['a', 'todo'], ['b', ''], ['c', 'done'], ['d', 'todo']], [undefined, 'select'])
    mergeCells(t, 0, 1, 1, 1)
    const lanes = boardLanes(t, 1)
    expect(lanes.map((l) => [l.value, laneCards(t, 1, l)])).toEqual([['todo', [[0, 1], [3]]], ['done', [[2]]]])
    moveCard(t, 1, 1, { value: 'done', beside: { row: 2, side: 'after' } })
    expect(names(t)).toBe('cabd')
    expect(t.merges).toEqual([{ r: 1, c: 1, rs: 2, cs: 1 }])
    expect(boardLanes(t, 1).map((l) => l.rows)).toEqual([[3], [0, 1, 2]])
  })
  it('merged in another column — a card per row; its lane changes, the merge is never torn', () => {
    const t = make([['p', 'todo'], ['', 'done'], ['q', 'done']], [undefined, 'select'])
    mergeCells(t, 0, 0, 1, 0)
    moveCard(t, 1, 0, { value: 'done', beside: { row: 2, side: 'after' } })
    expect(t.merges).toEqual([{ r: 0, c: 0, rs: 2, cs: 1 }])
    expect(tableValue(t)).toEqual([{ h0: 'p', h1: 'done' }, { h0: 'p', h1: 'done' }, { h0: 'q', h1: 'done' }])
  })
  it('a row added in a lane keeps the merges below in their place', () => {
    const t = make([['a', 'x'], ['b', 'y'], ['', 'y']], [undefined, 'select'])
    mergeCells(t, 1, 0, 2, 0)
    expect(addToLane(t, 1, 'x')).toBe(1)
    expect(t.merges).toEqual([{ r: 2, c: 0, rs: 2, cs: 1 }])
  })
})

describe('a board’s cards and lanes', () => {
  const board = () => make([['a', 'x'], ['b', 'x'], ['c', 'y'], ['d', '']], [undefined, 'select'])
  it('a card put between two; within its own lane; into the rows with none', () => {
    const t = board()
    moveCard(t, 1, 2, { value: 'x', beside: { row: 1, side: 'before' } })
    expect(names(t)).toBe('acbd')
    moveCard(t, 1, 0, { value: 'x', beside: { row: 2, side: 'after' } })
    expect(names(t)).toBe('cbad')
    moveCard(t, 1, 0, { value: '' })
    expect(boardLanes(t, 1).at(-1)).toEqual({ value: '', rows: [2, 3] })
    expect(names(t)).toBe('badc')
  })
  it('lanes added, moved, taken away — only empty ones; kept in the file', () => {
    const t = board()
    addLane(t, 1, ' новая | 1 ')
    addLane(t, 1, 'x')
    expect(t.lanes).toEqual(['x', 'y', 'новая | 1'])
    moveLane(t, 1, 'новая | 1', 'x', 'before')
    expect(boardLanes(parseTable(tableMd(t)), 1).map((l) => l.value)).toEqual(['новая | 1', 'x', 'y', ''])
    removeLane(t, 1, 'x')
    removeLane(t, 1, 'новая | 1')
    expect(t.lanes).toEqual(['x', 'y'])
  })
  it('by which column: the cells and their types stay as they are', () => {
    const t = make([['a', 'x', '[x]'], ['b', 'x', '[x]']], [undefined, undefined, 'check'])
    expect(boardColumns(t)).toEqual([0, 1])
    setBoard(t, 1)
    expect([t.board, t.types?.[1]]).toEqual([1, undefined])
    setBoard(t, 2)
    expect(t.board).toBe(1)
    expect(parseTable(tableMd(t)).board).toBe(1)
    setBoard(t, 'columns')
    expect(parseTable(tableMd(t)).board).toBe('columns')
    expect(tableMd(t)).not.toContain('types=,select')
  })
})

describe('the rows’ own dates', () => {
  const at = (h: number) => new Date(2026, 11, 28, h, 5)
  const dated = () => {
    const t = make([['a', '1'], ['b', '2']])
    setStampColumn(t, 'created', true, at(1))
    setStampColumn(t, 'updated', true, at(1))
    return t
  }
  const dates = (t: TableModel) => t.rows.map((r) => [r[stampColumn(t, 'created')!], r[stampColumn(t, 'updated')!]])
  it('a changed cell — «updated» only; the same text, a sort — no change; the dates are not typed', () => {
    const t = dated()
    expect(t.head).toEqual(['h0', 'h1', 'Создано', 'Обновлено'])
    writeCell(t, 0, 0, 'z', at(9))
    writeCell(t, 1, 0, 'b', at(9))
    writeCell(t, 1, 2, 'x', at(9))
    const [made, changed] = ['2026-12-28 01:05', '2026-12-28 09:05']
    expect(dates(t)).toEqual([[made, changed], [made, made]])
    sortRowsBy(t, 0, 1)
    expect(dates(t)).toEqual([[made, made], [made, changed]])
    clearRange(t, { r0: 1, c0: 2, r1: 1, c1: 3 })
    expect(dates(t)[1][1]).toBe(changed)
  })
  it('a merged cell — every row it stands over; the dates are never merged', () => {
    const t = dated()
    mergeCells(t, 0, 2, 1, 2)
    expect(t.merges).toBeUndefined()
    mergeCells(t, 0, 0, 1, 0)
    writeCell(t, 0, 0, 'z', at(10))
    expect(dates(t).map((d) => d[1])).toEqual(['2026-12-28 10:05', '2026-12-28 10:05'])
  })
  it('a new row has both; pasted over — the dates stay the table’s', () => {
    const t = dated()
    insertRowAt(t, 1)
    expect(dates(t)[1].every(Boolean)).toBe(true)
    pasteGridInto(t, [['p', 'q', 'r'], ['s', 't', 'u']], { r: 2, c: 0 })
    expect(t.rows).toHaveLength(4)
    expect(t.rows[2].slice(0, 3)).toEqual(['p', 'q', '2026-12-28 01:05'])
    expect(dates(t).slice(2).every((d) => /^\d{4}-/.test(d[1]))).toBe(true)
    expect(dates(t)[3][0]).toMatch(/^\d{4}-/)
  })
  it('filled from a value: a row that stayed the same keeps its dates; not «edited» by them', () => {
    const t = make([['']])
    fillFromValue(t, [{ n: 1 }, { n: 2 }], 'k1')
    t.stamps![0].created = '2020-01-01 00:00'
    setStampColumn(t, 'created', true)
    expect(t.filled).toBe(tableHash(t))
    fillFromValue(t, [{ n: 3 }, { n: 1 }], 'k2')
    expect(t.head).toEqual(['n', 'Создано'])
    expect(t.rows[1]).toEqual(['1', '2020-01-01 00:00'])
    expect(t.rows[0][1]).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/)
    expect(t.filled).toBe(tableHash(t))
  })
  it('a sheet imported — the columns stay; taken away; kept in the file; an empty table is still blank', () => {
    const t = dated()
    importGrid(t, { rows: [['x', 'y', 'z'], ['1', '2', '3']], merges: [] }, true)
    expect(t.head).toEqual(['x', 'y', 'z', 'Создано', 'Обновлено'])
    expect(parseTable(tableMd(t)).types).toEqual(t.types)
    setStampColumn(t, 'created', false)
    expect(t.head).toEqual(['x', 'y', 'z', 'Обновлено'])
    const blank = make([['', '']])
    blank.head = ['', '']
    setStampColumn(blank, 'updated', true)
    insertRowAt(blank, 0)
    expect(isBlankTable(blank)).toBe(true)
  })
  it('the height kept within its bounds', () => {
    const src = (h: string) => parseTable(`<!-- qa:table h=${h} -->\n| a |\n| --- |`)
    expect([src('420').height, src('5').height, src('x').height]).toEqual([420, 200, undefined])
    expect(tableMd(src('420')).split('\n')[0]).toBe('<!-- qa:table h=420 -->')
  })
})
