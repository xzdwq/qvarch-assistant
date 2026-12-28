import { describe, expect, it } from 'vitest'
import { addColumn, addToLane, boardLanes, checkCell, columnType, isChecked, moveCard, parseTable, progressOf, removeColumn, selectOptions, setBoard, setColumnType, tableMd } from '../../src/notebook/blocks/table/model'

const src = ['<!-- qa:table types=,select,check,progress board=1 -->', '| Задача | Статус | Готово | % |', '| --- | --- | --- | --- |', '| A | в работе | [ ] | 40 |', '| B | готово | [x] | 100% |', '| C | в работе | | 0.5 |', '| D | | | |'].join('\n')

describe('a table’s typed columns', () => {
  it('read from its settings and written back the same', () => {
    const t = parseTable(src)
    expect(t.types).toEqual([undefined, 'select', 'check', 'progress'])
    expect(t.board).toBe(1)
    expect(tableMd(parseTable(tableMd(t)))).toBe(tableMd(t))
    expect(tableMd(t).split('\n')[0]).toBe('<!-- qa:table types=,select,check,progress board=1 -->')
  })
  it('a board not by boxes; all text — no setting kept', () => {
    expect(parseTable(src.replace('board=1', 'board=2')).board).toBeUndefined()
    const t = parseTable(src)
    for (let c = 0; c < 4; c++) setColumnType(t, c, 'text')
    expect(t.types).toBeUndefined()
    setBoard(t, undefined)
    expect(tableMd(t).startsWith('|')).toBe(true)
  })
  it('columns put and deleted: the types and the board’s column follow', () => {
    const t = parseTable(src)
    addColumn(t, 0)
    expect(t.types).toEqual([undefined, undefined, 'select', 'check', 'progress'])
    expect(t.board).toBe(2)
    removeColumn(t, 2)
    expect(t.board).toBeUndefined()
    expect(columnType(t, 2)).toBe('check')
  })
})

describe('cells by type', () => {
  it('a box, progress', () => {
    expect(['[x]', '[X]', '✓', 'да', 'yes'].every(isChecked)).toBe(true)
    expect(['[ ]', '', 'нет'].some(isChecked)).toBe(false)
    expect(checkCell(true)).toBe('[x]')
    expect([progressOf('40'), progressOf('100%'), progressOf('0.5'), progressOf('250'), progressOf('x')]).toEqual([40, 100, 50, 100, undefined])
  })
  it('a choice’s values — the column’s own, each once', () => {
    const t = parseTable(src)
    expect(selectOptions(t, 1)).toEqual(['в работе', 'готово'])
  })
})

describe('a table as a board', () => {
  it('a lane per value, the rows with none last', () => {
    expect(boardLanes(parseTable(src), 1)).toEqual([
      { value: 'в работе', rows: [0, 2] },
      { value: 'готово', rows: [1] },
      { value: '', rows: [3] },
    ])
  })
  it('a card moved — the lanes keep their order and stay when emptied; a row added after its lane’s last', () => {
    const t = parseTable(src)
    moveCard(t, 1, 0, { value: 'готово' })
    // (after the lane's last card: B, then A)
    expect(t.rows.map((r) => r[0])).toEqual(['B', 'A', 'C', 'D'])
    expect(boardLanes(t, 1)[0]).toEqual({ value: 'в работе', rows: [2] })
    expect(parseTable(tableMd(t)).lanes).toEqual(['в работе', 'готово'])
    moveCard(t, 1, 2, { value: 'готово' })
    expect(boardLanes(t, 1).map((l) => [l.value, l.rows.length])).toEqual([['в работе', 0], ['готово', 3], ['', 1]])
    moveCard(t, 1, 2, { value: 'в работе' })
    expect(addToLane(t, 1, 'в работе')).toBe(3)
    expect(t.rows[3]).toEqual(['', 'в работе', '', ''])
  })
})
