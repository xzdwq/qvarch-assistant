import { describe, expect, it } from 'vitest'
import { attrPicks, withOption, type AttrDef } from '../../src/shared/tracker/attributes'

const proj: AttrDef = { id: 'p', name: 'Проект', short: 'ПРО', color: '#f00', active: true, options: [{ id: 'a', label: 'Альфа' }, { id: 'b', label: 'Бета' }] }
const off: AttrDef = { id: 'x', name: 'Старое', short: 'СТА', color: '#0f0', active: false, options: [{ id: 'z', label: 'Альфа-2' }] }

describe('«#» offers the attributes’ values', () => {
  it('nothing typed — every value of the active attributes, no new one', () => {
    expect(attrPicks([proj, off], '').map((p) => p.label)).toEqual(['Альфа', 'Бета'])
  })
  it('a part of a value — that value; the word itself offered as a new one', () => {
    const picks = attrPicks([proj, off], 'аль')
    expect(picks[0]).toMatchObject({ attr: 'p', option: 'a', label: 'Альфа', name: 'Проект' })
    expect(picks[1]).toMatchObject({ attr: 'p', label: 'аль', create: true })
    expect(picks).toHaveLength(2)
  })
  it('a value typed whole (any case) — no new one offered', () => {
    expect(attrPicks([proj], 'бета').filter((p) => p.create)).toEqual([])
  })
})

describe('withOption', () => {
  it('a new value is put at the end of its list', () => {
    const r = withOption([proj], 'p', '  Гамма ', () => 'g')
    expect(r.option).toBe('g')
    expect(r.defs[0].options.map((o) => o.label)).toEqual(['Альфа', 'Бета', 'Гамма'])
  })
  it('the same label already there — that one, nothing added', () => {
    const r = withOption([proj], 'p', 'альфа', () => 'g')
    expect(r.option).toBe('a')
    expect(r.defs[0].options).toHaveLength(2)
  })
  it('no such attribute or an empty word — nothing', () => {
    expect(withOption([proj], 'nope', 'X', () => 'g').option).toBeUndefined()
    expect(withOption([proj], 'p', '  ', () => 'g').option).toBeUndefined()
  })
})
