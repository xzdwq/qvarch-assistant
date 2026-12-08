import { describe, expect, it } from 'vitest'
import { boardColumns, newNoteProps, parseQuery, queryBody, queryColumns, runQuery, type QueryNote } from '../../src/shared/notebook/noteQuery'

const day = (s: string) => new Date(`${s}T12:00:00`).getTime()
const n = (path: string, props: QueryNote['props'], tags: string[] = []): QueryNote => ({ path, name: path.split('/').pop()!.replace(/\.md$/, ''), mtime: day('2026-12-01'), ctime: day('2026-11-01'), props, tags })
const notes = [
  n('Проекты/A.md', { status: 'в работе', due: '2026-12-10', points: 3, owner: ['Анна', 'Борис'], done: false }, ['работа']),
  n('Проекты/B.md', { status: 'готово', due: '2026-12-20', points: 10, done: true }, ['работа/релиз']),
  n('Проекты/C.md', { status: 'в работе', points: 2 }),
  n('Прочее/D.md', { status: 'идея' }, ['работа']),
]
const run = (body: string) => runQuery(parseQuery(body), notes, '2026-12-08').map((x) => x.name)

describe('a collection’s text', () => {
  it('read and written back the same', () => {
    const body = 'folder: Проекты\ntag: работа, срочно\nwhere: status != готово\nwhere: due <= today+7\nwhere: owner\nsort: -due, file.name\ncolumns: status, due\nview: board\ngroup: status\nlimit: 5'
    expect(queryBody(parseQuery(body))).toBe(body)
  })
  it('unknown lines and a wrong view skipped', () => {
    expect(parseQuery('foo: bar\nview: cards')).toMatchObject({ view: 'table', where: [] })
  })
})

describe('the notes a collection picks', () => {
  it('by folder and tags (a nested tag counts for its parent)', () => {
    expect(run('folder: Проекты')).toEqual(['A', 'B', 'C'])
    expect(run('tag: работа')).toEqual(['A', 'B', 'D'])
    expect(run('folder: Проекты\ntag: работа/релиз')).toEqual(['B'])
  })
  it('by properties: = != ~, numbers as numbers, a list by any item', () => {
    expect(run('where: status = в работе')).toEqual(['A', 'C'])
    expect(run('where: status != в работе')).toEqual(['B', 'D'])
    expect(run('where: points > 2')).toEqual(['A', 'B'])
    expect(run('where: owner = борис')).toEqual(['A'])
    expect(run('where: status ~ ГОТ')).toEqual(['B'])
    expect(run('where: done = да')).toEqual(['B'])
  })
  it('dates relative to today; a key alone — has a value; `= ` — has none', () => {
    expect(run('where: due <= today+7')).toEqual(['A'])
    expect(run('where: due')).toEqual(['A', 'B'])
    expect(run('where: due =')).toEqual(['C', 'D'])
    expect(run('where: file.created < today')).toEqual(['A', 'B', 'C', 'D'])
  })
  it('sorted (no value — last either way), limited; the collection’s own note left out', () => {
    expect(run('sort: -points')).toEqual(['B', 'A', 'C', 'D'])
    expect(run('sort: due')).toEqual(['A', 'B', 'C', 'D'])
    expect(run('sort: -due\nlimit: 1')).toEqual(['B'])
    expect(runQuery(parseQuery(''), notes, '2026-12-08', 'Прочее/D.md').map((x) => x.name)).toEqual(['A', 'B', 'C'])
  })
})

describe('what a collection shows and makes', () => {
  it('columns: the ones named, else the properties most used', () => {
    expect(queryColumns(parseQuery('columns: due'), notes)).toEqual(['due'])
    expect(queryColumns(parseQuery(''), notes)[0]).toBe('status')
  })
  it('a board: a column per value, the notes with none last', () => {
    expect(boardColumns(notes, 'due').map((c) => [c.value, c.notes.length])).toEqual([['2026-12-10', 1], ['2026-12-20', 1], ['', 2]])
  })
  it('a new note gets the `=` values and the board column’s value', () => {
    expect(newNoteProps(parseQuery('where: status = в работе\nwhere: kind = bug\nwhere: due = today\nwhere: file.name = x'), { key: 'status', value: 'готово' })).toEqual({ status: 'готово', kind: 'bug' })
  })
})
