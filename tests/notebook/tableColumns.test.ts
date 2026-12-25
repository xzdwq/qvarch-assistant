import { describe, expect, it } from 'vitest'
import { noteMaskers } from '../../src/notebook/engine/hiddenValues'
import { addColumn, cellVAlign, hiddenKeys, mergeCells, parseTable, removeColumn, removeColumns, removeRows, setVAlign, shownValue, sortRowsBy, tableMd, tableValue, toggleHidden, touchedBy, type TableModel } from '../../src/notebook/blocks/table/model'
import { chunksOf, maskPrivateBlocks } from '../../src/shared/notebook/kbChunks'
import { HIDDEN_FOR_MODEL as H, HIDDEN_ON_SCREEN, maskNoteText, restoreHidden } from '../../src/shared/notebook/hiddenFields'
import { wordAt } from '../../src/shared/wordAt'

const make = (rows: string[][]): TableModel => ({ head: rows[0].map((_, i) => `h${i}`), rows: rows.map((r) => [...r]), align: rows[0].map(() => undefined) })

describe('a table sorted with merged cells', () => {
  /** b(2 rows: 5, 3), a(1), c(3 rows: 9, 7, 8) */
  const grouped = () => {
    const t = make([['b', '5'], ['', '3'], ['a', '4'], ['c', '9'], ['', '7'], ['', '8']])
    mergeCells(t, 0, 0, 1, 0)
    mergeCells(t, 3, 0, 5, 0)
    return t
  }
  const seen = (t: TableModel) => tableValue(t).map((r) => `${r.h0}${r.h1}`)
  it('by the merged column — the groups move whole', () => {
    const t = grouped()
    sortRowsBy(t, 0, 1)
    expect(seen(t)).toEqual(['a4', 'b5', 'b3', 'c9', 'c7', 'c8'])
    expect(t.merges).toEqual(expect.arrayContaining([{ r: 1, c: 0, rs: 2, cs: 1 }, { r: 3, c: 0, rs: 3, cs: 1 }]))
    sortRowsBy(t, 0, -1)
    expect(seen(t)).toEqual(['c9', 'c7', 'c8', 'b5', 'b3', 'a4'])
  })
  it('by another column — inside each group, the groups by their first value', () => {
    const t = grouped()
    sortRowsBy(t, 1, 1)
    expect(seen(t)).toEqual(['b3', 'b5', 'a4', 'c7', 'c8', 'c9'])
    sortRowsBy(t, 1, -1)
    expect(seen(t)).toEqual(['c9', 'c8', 'c7', 'b5', 'b3', 'a4'])
    // (what is kept in the file: the text in the group's first row)
    expect(t.rows.map((r) => r[0])).toEqual(['c', '', '', 'b', '', 'a'])
  })
  it('groups inside groups; merges like bricks stay as they are; merged along the row — with it', () => {
    const t = make([['g', 'y', '2'], ['', '', '1'], ['', 'x', '3'], ['f', 'z', '0']])
    mergeCells(t, 0, 0, 2, 0)
    mergeCells(t, 0, 1, 1, 1)
    sortRowsBy(t, 2, 1)
    expect(tableValue(t).map((r) => r.h0 + r.h1 + r.h2)).toEqual(['fz0', 'gy1', 'gy2', 'gx3'])
    const bricks = make([['a', '3'], ['', 'q'], ['1', '']])
    mergeCells(bricks, 0, 0, 1, 0)
    mergeCells(bricks, 1, 1, 2, 1)
    const before = tableMd(bricks)
    sortRowsBy(bricks, 1, 1)
    expect(tableMd(bricks)).toBe(before)
    const wide = make([['b', ''], ['a', '1']])
    mergeCells(wide, 0, 0, 0, 1)
    sortRowsBy(wide, 0, 1)
    expect(wide.merges).toEqual([{ r: 1, c: 0, rs: 1, cs: 2 }])
  })
})

describe('the rows and columns chosen cells touch', () => {
  it('a merged cell — all it stands over; deleted together', () => {
    const t = make([['a', '1', 'x'], ['', '2', 'y'], ['b', '3', 'z']])
    mergeCells(t, 0, 0, 1, 0)
    expect(touchedBy(t, { r0: 0, c0: 0, r1: 0, c1: 0 })).toEqual({ rows: [0, 1], cols: [0] })
    expect(touchedBy(t, { r0: 2, c0: 2, r1: 1, c1: 1 })).toEqual({ rows: [1, 2], cols: [1, 2] })
    expect(touchedBy(t, { r0: -1, c0: 1, r1: -1, c1: 1 })).toEqual({ rows: [], cols: [1] })
    expect(removeColumns(t, [0, 1, 2])).toBe(false)
    expect(removeColumns(t, [1, 2])).toBe(true)
    expect(t.head).toEqual(['h0'])
    removeRows(t, [0, 1])
    expect(t.rows).toEqual([['b']])
    expect(t.merges).toBeUndefined()
  })
})

describe('the columns’ own look', () => {
  it('kept in the file, follows the columns', () => {
    const t = make([['a', 'p', 'x']])
    setVAlign(t, 2, 'bottom')
    toggleHidden(t, 1)
    const md = tableMd(t)
    expect(md.split('\n')[0]).toBe('<!-- qa:table valign=,,bottom hide=1 -->')
    const back = parseTable(md)
    addColumn(back, 0)
    expect(hiddenKeys(back)).toEqual(['h1'])
    expect(back.valign).toEqual([undefined, undefined, undefined, 'bottom'])
    removeColumn(back, 2)
    expect(back.hidden).toBeUndefined()
    toggleHidden(t, 1)
    setVAlign(t, 2, 'top')
    expect(tableMd(t).split('\n')[0]).toBe('<!-- qa:table valign=,,top -->')
  })
  it('a merged cell not set — in the middle; set — as set', () => {
    const t = make([['a']])
    expect([cellVAlign(t, 0, true), cellVAlign(t, 0, false)]).toEqual(['middle', 'top'])
    setVAlign(t, 0, 'top')
    expect(cellVAlign(t, 0, true)).toBe('top')
  })
})

describe('a hidden column', () => {
  const note = ['# Keys', '<!-- qa:table name=acc hide=1 -->', '| login | pass |', '| --- | --- |', '| ann | p\\|1 |', '| bob |  |', '| eve | zz |', '', 'after'].join('\n')
  const read = maskNoteText(note)
  it('dots on the screen; the AI and the knowledge base never read it', () => {
    const t = parseTable(note.split('\n').slice(1, 7).join('\n'))
    expect(shownValue(t).map((r) => r.pass)).toEqual([HIDDEN_ON_SCREEN, '', HIDDEN_ON_SCREEN])
    expect(read).toContain(`| ann | ${H} |`)
    expect(read).toContain('| login | pass |')
    expect(read).not.toMatch(/p\\\|1|zz/)
    expect(read.split('\n')).toHaveLength(note.split('\n').length)
    expect(maskPrivateBlocks(note)).not.toContain('zz')
    expect(JSON.stringify(chunksOf(note))).not.toContain('zz')
    expect(noteMaskers(note).get('acc')!(tableValue(t))).toEqual([{ login: 'ann', pass: H }, { login: 'bob', pass: '' }, { login: 'eve', pass: H }])
  })
  it('written back by the AI — each row gets its own value, moved or edited', () => {
    expect(restoreHidden(note, read)).toBe(note)
    const lines = read.split('\n')
    const moved = [...lines.slice(0, 4), lines[6], '| new | n |', lines[4].replace('ann', 'anna'), lines[5], ...lines.slice(7)].join('\n')
    const got = restoreHidden(note, moved).split('\n')
    expect(got.slice(4, 8)).toEqual(['| eve | zz |', '| new | n |', '| anna | p\\|1 |', '| bob |  |'])
  })
  it('the AI taking `hide` away does not get the values', () => {
    expect(restoreHidden(note, read.replace(' hide=1', ''))).not.toContain('zz')
  })
})

describe('the word under a click', () => {
  const at = (text: string, part: string) => wordAt(text, text.indexOf(part) + 1)
  it('between two blanks, without the signs around it', () => {
    expect(at('see svc\\admin_1, then', 'svc')).toBe('svc\\admin_1')
    expect(at('a **bold** b', 'bold')).toBe('bold')
    expect(at('call (now)', 'now')).toBe('now')
    expect(at('P@ss!w0rd# x', 'P@')).toBe('P@ss!w0rd#')
    expect(at('__init__ {{var}}', '__')).toBe('__init__')
    expect(at('__init__ {{var}}', 'var')).toBe('{{var}}')
  })
  it('an address or an e-mail whole', () => {
    expect(at('go https://x.test/a?b=(1). ok', 'x.test')).toBe('https://x.test/a?b=(1)')
    expect(at('[docs](https://x.test/a), more', 'x.test')).toBe('https://x.test/a')
    expect(at('write <mailto:a.b@x.test>;', 'a.b')).toBe('a.b@x.test')
  })
  it('a blank — none; right after a word — it', () => {
    expect(wordAt('a  b', 2)).toBeUndefined()
    expect(wordAt('abc', 3)).toBe('abc')
    expect(wordAt('', 0)).toBeUndefined()
  })
})
