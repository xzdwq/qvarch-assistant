import { describe, expect, it } from 'vitest'
import { dateUnknownRows, insertRowAt, newTable, parseTable, removeRows, setStampColumn, sortRowsBy, tableMd, writeCell, type TableModel } from './tableTestKit'

const at = (h: number) => new Date(2026, 11, 28, h, 5)
const time = (h: number) => `2026-12-28 ${String(h).padStart(2, '0')}:05`
/** Three rows, each dated by its own hour (1, 2, 3); the second changed at 9. */
function dated(): TableModel {
  const t: TableModel = { head: ['n', 'v'], rows: [], align: [undefined, undefined] }
  ;['a', 'b', 'c'].forEach((x, i) => {
    t.rows.push([x, ''])
    dateUnknownRows(t, at(i + 1))
  })
  writeCell(t, 1, 1, 'z', at(9))
  return t
}
const created = (t: TableModel) => t.stamps!.map((s) => s.created?.slice(11))
/** The table's text with its rows edited by hand. */
const edited = (t: TableModel, edit: (rows: string[]) => string[]) => {
  const lines = tableMd(t).split('\n')
  return parseTable([...lines.slice(0, 3), ...edit(lines.slice(3))].join('\n'))
}

describe('the rows’ dates kept while not seen', () => {
  it('a column put later has them; taken away and put back — the same; kept in the file', () => {
    let t = parseTable(tableMd(dated()))
    setStampColumn(t, 'created', true)
    setStampColumn(t, 'updated', true)
    const rows = [['a', '', time(1), time(1)], ['b', 'z', time(2), time(9)], ['c', '', time(3), time(3)]]
    expect(t.rows).toEqual(rows)
    t = parseTable(tableMd(t))
    expect(t.rows).toEqual(rows)
    setStampColumn(t, 'created', false)
    t = parseTable(tableMd(t))
    setStampColumn(t, 'updated', false)
    t = parseTable(tableMd(t))
    expect(t.head).toEqual(['n', 'v'])
    writeCell(t, 0, 1, 'y', at(12))
    setStampColumn(t, 'created', true)
    setStampColumn(t, 'updated', true)
    expect(t.rows.map((r) => r.slice(2))).toEqual([[time(1), time(12)], [time(2), time(9)], [time(3), time(3)]])
  })
  it('they go with their rows: sorted, put, deleted', () => {
    const t = dated()
    sortRowsBy(t, 0, -1)
    expect(created(t)).toEqual(['03:05', '02:05', '01:05'])
    insertRowAt(t, 1)
    removeRows(t, [0])
    expect(created(t).slice(1)).toEqual(['02:05', '01:05'])
  })
  it('edited outside the app: rows put, deleted, moved, changed keep whose dates are whose', () => {
    const t = dated()
    expect(created(edited(t, (r) => [r[0], '| new | |', ...r.slice(1)]))).toEqual(['01:05', undefined, '02:05', '03:05'])
    expect(created(edited(t, (r) => r.slice(1)))).toEqual(['02:05', '03:05'])
    expect(created(edited(t, (r) => [r[2], r[0], r[1]]))).toEqual(['03:05', '01:05', '02:05'])
    expect(created(edited(t, (r) => [r[0], '| other | |', r[2]]))).toEqual(['01:05', '02:05', '03:05'])
  })
  it('a row not known is dated once; a new table’s rows are; the same text read and written — the same', () => {
    const t = parseTable('| a |\n| --- |\n| 1 |')
    expect(t.stamps).toBeUndefined()
    setStampColumn(t, 'created', true, at(5))
    expect(t.rows).toEqual([['1', time(5)]])
    expect(newTable(2, 3).stamps!.every((s) => s.created && s.updated)).toBe(true)
    for (const x of [dated(), t, newTable(2, 40)]) expect(tableMd(parseTable(tableMd(x)))).toBe(tableMd(x))
    // (rows made together take a few letters)
    expect(tableMd(newTable(1, 40)).split('\n')[0]).toMatch(/stamps=[0-9a-z]+\*39 keys=\w{78} -->$/)
  })
  it('broken words in the file — the dates not known, the table read', () => {
    for (const w of ['stamps=!!!,*9 keys=zz', 'stamps=zzzzzzzzzzzz keys=ab', 'stamps=-*99999999999 keys=abab']) expect(parseTable(`<!-- qa:table ${w} -->\n| a |\n| --- |\n| 1 |`).stamps).toEqual([{}])
  })
})
