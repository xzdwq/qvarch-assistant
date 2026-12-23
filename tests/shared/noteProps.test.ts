import { describe, expect, it } from 'vitest'
import { propAs, propFromText, propMap, propsOf, moveProp, renameProp, withFrontMatter, withProp } from '../../src/shared/notebook/noteProps'
import { headTags } from '../../src/notebook/domain/graph/tags'

const note = ['---', 'status: в работе', 'due: 2026-12-31', 'done: false', 'points: 3', 'tags: [a, "b, c"]', 'owners:', '  - Анна', '  - "Борис"', '# a comment', 'nested:', '  x: 1', '---', '# Заметка', 'текст'].join('\n')

describe('a note’s properties', () => {
  it('read flat, each with its type; a nested map — its text', () => {
    expect(propsOf(note)).toEqual([
      { key: 'status', value: 'в работе', type: 'text' },
      { key: 'due', value: '2026-12-31', type: 'date' },
      { key: 'done', value: false, type: 'check' },
      { key: 'points', value: 3, type: 'number' },
      { key: 'tags', value: ['a', 'b, c'], type: 'list' },
      { key: 'owners', value: ['Анна', 'Борис'], type: 'list' },
      { key: 'nested', value: 'x: 1', type: 'text' },
    ])
  })
  it('none without front matter; an unclosed one is no front matter', () => {
    expect(propsOf('# a\n---\nb: 1\n---')).toEqual([])
    expect(propsOf('---\nb: 1')).toEqual([])
  })
  it('after a shared note’s mark', () => {
    const t = '<!-- qa:shared doc=00000000-0000-0000-0000-000000000000 -->\n---\nstatus: x\n---\ntext'
    expect(propMap(t)).toEqual({ status: 'x' })
    expect(withProp(t, 'due', '2027-01-01').split('\n').slice(0, 5)).toEqual(['<!-- qa:shared doc=00000000-0000-0000-0000-000000000000 -->', '---', 'status: x', 'due: 2027-01-01', '---'])
  })
})

describe('a property written', () => {
  it('set in place; a list replaces its lines; the other lines stay (comments too)', () => {
    const t = withProp(withProp(note, 'status', 'готово'), 'owners', ['Вера'])
    expect(t).toContain('status: готово\ndue: 2026-12-31')
    expect(t).toContain('owners:\n  - Вера\n# a comment')
    expect(propMap(t).owners).toEqual(['Вера'])
  })
  it('a new one — at the end; no front matter — made at the start', () => {
    expect(withProp(note, 'new', true)).toContain('  x: 1\nnew: true\n---')
    expect(withProp('# T\nbody', 'status', 'x')).toBe('---\nstatus: x\n---\n# T\nbody')
    expect(withProp('', 'k', 1)).toBe('---\nk: 1\n---')
  })
  it('a text that would read as something else is quoted, and read back the same', () => {
    for (const v of ['42', 'yes', 'a: b', '#tag', ' lead', 'x "y"', '']) expect(propMap(withProp('', 'k', v)).k).toBe(v)
  })
  it('taken away; the last one — the front matter goes too', () => {
    expect(propMap(withProp(note, 'owners', undefined)).owners).toBeUndefined()
    expect(withProp('---\nk: 1\n---\ntext', 'k', undefined)).toBe('text')
  })
  it('renamed in place; a name taken — as it was', () => {
    expect(renameProp(note, 'due', 'срок')).toContain('status: в работе\nсрок: 2026-12-31\ndone')
    expect(renameProp(note, 'due', 'status')).toBe(note)
  })
  it('an empty front matter made once', () => {
    expect(withFrontMatter('# a')).toBe('---\n---\n# a')
    expect(withFrontMatter(note)).toBe(note)
    expect(propsOf(withFrontMatter('# a'))).toEqual([])
  })
})

describe('typed values', () => {
  it('from the editor’s text', () => {
    expect(propFromText('list', ' a, b ,, c ')).toEqual(['a, b ,, c'])
    expect(propFromText('list', '  ')).toEqual([])
    expect(propFromText('check', 'да')).toBe(true)
    expect(propFromText('number', '2.5')).toBe(2.5)
    expect(propFromText('number', 'abc')).toBe('abc')
  })
  it('another type keeps what it can', () => {
    expect(propAs('list', 'a, b')).toEqual(['a, b'])
    expect(propAs('text', ['a', 'b'])).toBe('a, b')
    expect(propAs('date', 'not a date')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('the tree’s tags of a note with properties', () => {
  it('its `tags:` and its first line after them', () => {
    expect(headTags('---\ntags: [x, y]\n---\n#z text\n#not-head')).toEqual(['x', 'y', 'z'])
    expect(headTags('#a\n#b')).toEqual(['a'])
  })
})

describe('a property moved', () => {
  const keys = (t: string) => propsOf(t).map((p) => p.key)
  it('up and down, its lines whole (a list with its items); the others keep their order', () => {
    expect(keys(moveProp(note, 'owners', 0))).toEqual(['owners', 'status', 'due', 'done', 'points', 'tags', 'nested'])
    expect(keys(moveProp(note, 'status', 5))).toEqual(['due', 'done', 'points', 'tags', 'owners', 'status', 'nested'])
    expect(keys(moveProp(note, 'due', 99))).toEqual(['status', 'done', 'points', 'tags', 'owners', 'nested', 'due'])
    expect(propMap(moveProp(note, 'owners', 0)).owners).toEqual(['Анна', 'Борис'])
  })
  it('the text after the front matter and the comment stay as they were', () => {
    const t = moveProp(note, 'nested', 0)
    expect(t.endsWith('---\n# Заметка\nтекст')).toBe(true)
    expect(t.split('\n')).toContain('# a comment')
    expect(propMap(t).nested).toBe('x: 1')
  })
  it('to its own place, an unknown key, no front matter — the same text', () => {
    expect(moveProp(note, 'due', 1)).toBe(note)
    expect(moveProp(note, 'nope', 0)).toBe(note)
    expect(moveProp('# x', 'a', 0)).toBe('# x')
  })
})
