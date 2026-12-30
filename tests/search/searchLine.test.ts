import { describe, expect, it } from 'vitest'
import { withoutRecent, withRecent } from '../../src/shared/search/recent'
import { lineCrowded, lineWidth, LINE } from '../../src/shared/search/line'
import { askFor, recentGroups, resultGroups, rowsOf, stepRow, type SearchLabel } from '../../src/shared/search/rows'
import type { FeatureHit } from '../../src/shared/things/feature'
import type { FindResult, ThingHit } from '../../src/shared/things/thing'
import { DEFAULT_SEARCH_HOTKEY, searchHotkeyOr } from '../../src/shared/voice/hotkey'
import { mergeUi, DEFAULT_UI } from '../../src/shared/ui'

const note = (name: string, more: Partial<ThingHit> = {}): ThingHit => ({ id: `note:${name}.md`, kind: 'note', title: name, ...more })
const fn = (id: string, way: FeatureHit['way'] = 'window'): FeatureHit => ({ id, title: id, hint: '', icon: 'x', place: '', way })
const label = (id: string): SearchLabel => ({ id, title: id, icon: 'x' })
const titles = (r: FindResult, labels: SearchLabel[] = []) => resultGroups(r, labels).map((g) => g.title)

describe('the search line’s rows', () => {
  const r: FindResult = {
    features: { hits: [fn('section:http')], more: 0 },
    groups: [{ kind: 'note', hits: [note('План', { snippet: 'текст' }), note('Другая')], more: 7 }],
    related: { of: { id: 'note:План.md', title: 'План' }, ties: [{ hit: note('Другая'), why: 'ссылка', score: 1 }, { hit: note('Третья'), why: 'общая задача', score: 1 }] },
  }
  it('the functions first, then the things by kinds, then what the best is tied to — each once', () => {
    expect(titles(r)).toEqual(['Функции', 'Заметки', 'Связано: План'])
    expect(rowsOf(resultGroups(r, [])).map((x) => x.key)).toEqual(['section:http', 'note:План.md', 'note:Другая.md', 'more:note', 'note:Третья.md'])
    expect(resultGroups(r, [])[2].rows[0].hint).toBe('общая задача')
    expect(titles({ ...r, features: { ...r.features!, below: true } })).toEqual(['Заметки', 'Связано: План', 'Функции'])
  })
  it('the places in the note held to go first, each a row of its own that opens there', () => {
    const hit = (line: number) => note('План', { ref: `План.md#L${line}`, snippet: `строка ${line}` })
    const got = resultGroups({ groups: [{ kind: 'note', hits: [note('Другая')], more: 0 }], inside: [{ of: { id: 'note:План.md', title: 'План' }, hits: [hit(3), hit(8)], more: 2 }] }, [label('note:План.md')])
    expect(got.map((g) => g.title)).toEqual(['В тексте: План · ещё 2', 'Заметки'])
    expect(got[0].rows.map((x) => [x.title, x.place])).toEqual([['строка 3', 'строка 3'], ['строка 8', 'строка 8']])
    expect(got[0].rows[1]).toMatchObject({ pick: { do: 'thing', hit: { ref: 'План.md#L8' } } })
    expect(got[0].rows[1].label).toBeUndefined()
  })
  it('«ещё N» holds the search to the kind; held already — only told', () => {
    const more = rowsOf(resultGroups(r, [])).find((x) => x.key === 'more:note')!
    expect(more).toMatchObject({ title: 'Ещё 7', pick: { do: 'label' }, label: { id: 'kind:note', title: 'Заметки' } })
    const held = resultGroups(r, [label('kind:note')])
    expect(rowsOf(held).some((x) => x.key.startsWith('more:'))).toBe(false)
    expect(held.find((g) => g.key === 'note')!.title).toBe('Заметки · ещё 7')
  })
  it('a function of the notes becomes a label when picked, one of the window opens', () => {
    const rows = rowsOf(resultGroups({ features: { hits: [fn('section:a'), fn('block:http', 'notes'), fn('kind:note', 'things')], more: 0 }, groups: [] }, []))
    expect(rows.map((x) => x.pick.do)).toEqual(['feature', 'label', 'label'])
    expect(rows[2].hint).toBe('показать все')
    expect(rows.every((x) => x.label)).toBe(true)
  })
  it('what is a label already is not offered again', () => {
    const got = resultGroups({ features: { hits: [fn('section:a')], more: 0 }, groups: [{ kind: 'note', hits: [note('План')], more: 0 }] }, [label('section:a'), label('note:План.md')])
    expect(got).toEqual([])
  })
  it('the question: the labels, the words; more of a kind it is held to; nothing — not asked', () => {
    expect(askFor(' http ', [])).toEqual({ query: 'http' })
    expect(askFor('', [label('kind:note')])).toEqual({ query: '', within: ['kind:note'], limit: 20 })
    expect(askFor('x', [label('task:ABC-12')])).toEqual({ query: 'x', within: ['task:ABC-12'] })
    expect(askFor('  ', [])).toBeUndefined()
  })
  it('the row picked: by its key — rows added do not move it; gone — the first; round the ends', () => {
    const rows = rowsOf(resultGroups(r, []))
    expect(stepRow(rows, undefined, 0)?.key).toBe('section:http')
    expect(stepRow(rows, 'note:План.md', 0)?.key).toBe('note:План.md')
    expect(stepRow(rows, 'note:Нет.md', 0)?.key).toBe('section:http')
    expect(stepRow(rows, undefined, 1)?.key).toBe('note:План.md')
    expect(stepRow(rows, 'section:http', -1)?.key).toBe('note:Третья.md')
    expect(stepRow(rows, 'note:Третья.md', 1)?.key).toBe('section:http')
    expect(stepRow([], undefined, 1)).toBeUndefined()
  })
  it('the recent ones: in their order, what is gone left out', () => {
    const g = recentGroups(['note:Б.md', 'section:a', 'note:Нет.md', 'note:А.md'], { things: [note('А'), note('Б')], features: [fn('section:a')] })
    expect(g.map((x) => x.title)).toEqual(['Недавнее'])
    expect(rowsOf(g).map((x) => x.key)).toEqual(['note:Б.md', 'section:a', 'note:А.md'])
    expect(recentGroups([], { things: [], features: [] })).toEqual([])
  })
})

describe('what was opened last', () => {
  it('the last first, each once, not too many; a gone one taken out', () => {
    const many = Array.from({ length: 12 }, (_, i) => `note:${i}`).reduce<string[]>(withRecent, [])
    expect(many).toHaveLength(8)
    expect(many[0]).toBe('note:11')
    expect(withRecent(many, 'note:9')[0]).toBe('note:9')
    expect(withRecent(many, 'note:9')).toHaveLength(8)
    expect(withoutRecent(['a', 'b'], 'a')).toEqual(['b'])
  })
})

describe('the line’s width', () => {
  it('narrow till pressed; opened — grows with the text, within its limits', () => {
    expect(lineWidth({ open: false, text: 900 })).toBe(LINE.closed)
    expect(lineWidth({ open: true, text: 0 })).toBe(LINE.open)
    expect(lineWidth({ open: true, text: 500 })).toBe(500 + LINE.around)
    expect(lineWidth({ open: true, text: 5000 })).toBe(LINE.max)
  })
  it('the header has no room for an opened one: the sections give theirs', () => {
    expect(lineCrowded(LINE.least - 1)).toBe(true)
    expect(lineCrowded(LINE.least)).toBe(false)
  })
})

describe('its key', () => {
  it('kept with the interface’s settings; broken — the default, switched off — stays so', () => {
    expect(DEFAULT_UI.search.hotkey).toBe(DEFAULT_SEARCH_HOTKEY)
    expect(searchHotkeyOr('Ctrl+KeyA')).toBe(DEFAULT_SEARCH_HOTKEY)
    expect(searchHotkeyOr('')).toBe('')
    expect(mergeUi(DEFAULT_UI, { search: { hotkey: 'Alt+KeyF' } }).search.hotkey).toBe('Alt+KeyF')
    // (settings saved before there was one)
    const { search: _s, ...old } = DEFAULT_UI
    expect(mergeUi(old as typeof DEFAULT_UI).search.hotkey).toBe(DEFAULT_SEARCH_HOTKEY)
  })
})
