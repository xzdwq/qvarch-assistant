import { describe, expect, it } from 'vitest'
import { addColumn, columnMove, fillFromValue, groupColumns, groupOf, headRows, isSameOrder, mergeCells, moveColumns, parseTable, removeColumn, stepTarget, tableMd, tableValue, ungroup, wrapGroup, type HeadPart, type Side, type TableModel } from '../../src/notebook/blocks/table/model'

const make = (names: string): TableModel => ({ head: [...names], rows: [[...names].map((n) => `${n}1`), [...names].map((n) => `${n}2`)], align: [...names].map(() => undefined) })
const col = (t: TableModel, name: string): HeadPart => ({ kind: 'col', c: t.head.indexOf(name) })
const group = (t: TableModel, title: string): HeadPart => ({ kind: 'group', group: t.groups!.findIndex((g) => g.title === title) })
/** The head as brackets: `a G(b H(c d))`. */
function seen(t: TableModel): string {
  const walk = (from: number, to: number, after: number): string => {
    const out: string[] = []
    for (let c = from; c < to; ) {
      const g = (t.groups ?? []).findIndex((x, i) => i > after && x.c === c && x.c + x.cs <= to)
      if (g < 0) out.push(t.head[c++])
      else {
        out.push(`${t.groups![g].title}(${walk(c, c + t.groups![g].cs, g)})`)
        c += t.groups![g].cs
      }
    }
    return out.join(' ')
  }
  return walk(0, t.head.length, -1)
}
function move(t: TableModel, source: HeadPart, part: HeadPart, side: Side): boolean {
  const m = columnMove(t, source, { part, side })
  if (m) moveColumns(t, m)
  return !!m
}
/** a G(b H(c d)) e */
const nested = () => {
  const t = make('abcde')
  groupColumns(t, 1, 3, 'G')
  groupColumns(t, 2, 3, 'H')
  return t
}

describe('columns under common heads', () => {
  it('kept in the settings, any title, the Markdown head one row', () => {
    const t = nested()
    t.groups![1].title = 'План; 1.2 --> |x|'
    const md = tableMd(t)
    expect(md.split('\n')).toHaveLength(5)
    expect(parseTable(md).groups).toEqual(t.groups)
    expect(tableMd(parseTable(md))).toBe(md)
  })
  it('an edited file: out of the table or crossing — left out; a broken title does not break the table', () => {
    const src = (groups: string) => `<!-- qa:table groups=${groups} -->\n| a | b | c |\n| --- | --- | --- |`
    expect(parseTable(src('0.2.G;1.2.X;2.5.Y;0.0.Z')).groups).toEqual([{ c: 0, cs: 2, title: 'G' }])
    expect(parseTable(src('0.2.%E0%A4%A')).groups?.[0].title).toBe('%E0%A4%A')
    expect(parseTable(src('nope')).groups).toBeUndefined()
  })
  it('the head’s rows: a column down to the last one', () => {
    expect(headRows(make('ab'))).toEqual([[{ kind: 'col', c: 0, cs: 1, rs: 1 }, { kind: 'col', c: 1, cs: 1, rs: 1 }]])
    const [top, mid, low] = headRows(nested())
    expect(top.map((x) => [x.kind, x.c, x.cs, x.rs])).toEqual([['col', 0, 1, 3], ['group', 1, 3, 1], ['col', 4, 1, 3]])
    expect(mid.map((x) => [x.kind, x.c, x.cs, x.rs])).toEqual([['col', 1, 1, 2], ['group', 2, 2, 1]])
    expect(low.map((x) => x.c)).toEqual([2, 3])
  })
  it('every row of the head is filled to the table’s width, a merged head over different levels too', () => {
    const t = nested()
    t.merges = [{ r: -1, c: 3, rs: 1, cs: 2 }]
    const rows = headRows(t)
    const filled = rows.map(() => Array(5).fill(0) as number[])
    rows.forEach((r, y) => r.forEach((x) => { for (let i = 0; i < x.rs; i++) for (let j = 0; j < x.cs; j++) filled[y + i][x.c + j]++ }))
    expect(filled.flat().every((n) => n === 1)).toBe(true)
  })
  it('a group reaching into another takes it whole; the same columns — inside; over a group — outside', () => {
    const t = nested()
    groupColumns(t, 0, 2, 'X')
    expect(seen(t)).toBe('X(a G(b H(c d))) e')
    const p = make('ab')
    groupColumns(p, 0, 1, 'A')
    groupColumns(p, 0, 1, 'B')
    wrapGroup(p, 1, 'C')
    expect(seen(p)).toBe('A(C(B(a b)))')
    ungroup(p, 1)
    expect(seen(p)).toBe('A(B(a b))')
  })
  it('a column put next to one of a group joins it; at its edge from outside — does not', () => {
    const t = nested()
    addColumn(t, 1, 0)
    addColumn(t, 5, 4)
    t.head = [...'axbcdye']
    expect(seen(t)).toBe('a x G(b H(c d y)) e')
    for (const n of 'cdy') removeColumn(t, t.head.indexOf(n))
    expect(seen(t)).toBe('a x G(b) e')
  })
  it('filled with other columns — no groups', () => {
    const t = nested()
    fillFromValue(t, [{ q: 1 }], 'k')
    expect(t.groups).toBeUndefined()
  })
})

describe('columns moved', () => {
  it('next to a column — into its group; next to a group — beside it', () => {
    const t = nested()
    move(t, col(t, 'a'), col(t, 'd'), 'before')
    expect(seen(t)).toBe('G(b H(c a d)) e')
    move(t, col(t, 'a'), group(t, 'H'), 'after')
    expect(seen(t)).toBe('G(b H(c d) a) e')
    move(t, col(t, 'a'), group(t, 'G'), 'before')
    expect(seen(t)).toBe('a G(b H(c d)) e')
    expect(t.rows[0]).toEqual(['a1', 'b1', 'c1', 'd1', 'e1'])
  })
  it('a group with all its columns, into another group too; the last column out — the group goes', () => {
    const t = nested()
    move(t, group(t, 'H'), col(t, 'e'), 'after')
    expect(seen(t)).toBe('a G(b) e H(c d)')
    move(t, group(t, 'H'), col(t, 'b'), 'before')
    expect(seen(t)).toBe('a G(H(c d) b) e')
    move(t, col(t, 'c'), col(t, 'e'), 'after')
    move(t, col(t, 'd'), col(t, 'e'), 'after')
    expect(seen(t)).toBe('a G(b) e d c')
    // (a group never goes into itself)
    expect(columnMove(t, group(t, 'G'), { part: col(t, 'b'), side: 'before' })).toBeUndefined()
  })
  it('all a column has goes with it', () => {
    const t: TableModel = { ...make('abc'), align: ['right', undefined, 'center'], widths: [10, 20, 30], types: ['select', undefined, 'date'], hidden: [true, false, false], valign: ['top', undefined, 'bottom'], totals: [{ c: 0, kind: 'count' }, { c: 2, kind: 'max' }], board: 0 }
    move(t, col(t, 'a'), col(t, 'c'), 'after')
    expect(t).toMatchObject({ head: ['b', 'c', 'a'], align: [undefined, 'center', 'right'], widths: [20, 30, 10], types: [undefined, 'date', 'select'], hidden: [false, false, true], valign: [undefined, 'bottom', 'top'], totals: [{ c: 1, kind: 'max' }, { c: 2, kind: 'count' }], board: 2 })
  })
  it('merged cells: their columns move together, nothing is put between them', () => {
    const t = make('abcd')
    mergeCells(t, 0, 1, 0, 2)
    const before = tableValue(t).map((r) => JSON.stringify(Object.entries(r).sort()))
    move(t, col(t, 'c'), col(t, 'a'), 'before')
    expect(t.head.join('')).toBe('bcad')
    expect(t.merges).toEqual([{ r: 0, c: 0, rs: 1, cs: 2 }])
    move(t, col(t, 'd'), col(t, 'b'), 'after')
    expect(t.head.join('')).toBe('bcda')
    expect(tableValue(t).map((r) => JSON.stringify(Object.entries(r).sort()))).toEqual(before)
  })
  it('a merge across a group’s edge: the group alone does not go away from it', () => {
    const t = make('abcd')
    groupColumns(t, 0, 1, 'G')
    mergeCells(t, 0, 1, 0, 2)
    expect(columnMove(t, group(t, 'G'), { part: col(t, 'd'), side: 'after' })).toBeUndefined()
  })
  it('steps: past the neighbour, past a whole group, out of the group at its edge; none at the table’s edge', () => {
    const t = nested()
    const step = (p: HeadPart, dir: 1 | -1) => {
      const at = stepTarget(t, p, dir)
      return !!at && move(t, p, at.part, at.side)
    }
    expect(step(col(t, 'a'), -1)).toBe(false)
    step(col(t, 'a'), 1)
    expect(seen(t)).toBe('G(b H(c d)) a e')
    step(col(t, 'b'), 1)
    expect(seen(t)).toBe('G(H(c d) b) a e')
    step(col(t, 'b'), 1)
    expect(seen(t)).toBe('G(H(c d)) b a e')
    step(group(t, 'H'), -1)
    expect(seen(t)).toBe('H(c d) b a e')
  })
  it('back in its own place — no change', () => {
    const t = nested()
    expect(isSameOrder(t, columnMove(t, col(t, 'c'), { part: col(t, 'd'), side: 'before' })!)).toBe(true)
    expect(isSameOrder(t, columnMove(t, col(t, 'c'), { part: group(t, 'H'), side: 'before' })!)).toBe(false)
    expect(groupOf(t, 2)).toBe(1)
  })
})
