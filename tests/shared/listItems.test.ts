import { describe, expect, it } from 'vitest'
import { listItemLabel, listItemLink, listItemsFromText, propLabel, withListItems } from '../../src/shared/notebook/listItems'
import { propMap, withProp } from '../../src/shared/notebook/noteProps'

describe('a list item: a text or one link', () => {
  it('a Markdown link: its label and address', () => {
    expect(listItemLink('[Чат](qvarch://chat/room-a)')).toEqual({ label: 'Чат', to: { url: 'qvarch://chat/room-a' } })
    expect(listItemLink('  [](https://x.ru)  ')).toEqual({ label: 'https://x.ru', to: { url: 'https://x.ru' } })
  })
  it('a wiki link: the note, its label — the alias, else the note’s name', () => {
    expect(listItemLink('[[папка/Заметка#Раздел]]')).toEqual({ label: 'Заметка', to: { wiki: 'папка/Заметка#Раздел' } })
    expect(listItemLink('[[Заметка|подпись]]')).toEqual({ label: 'подпись', to: { wiki: 'Заметка' } })
  })
  it('an address bare is a link by itself', () => {
    expect(listItemLink('https://x.ru/a?b=1')).toEqual({ label: 'https://x.ru/a?b=1', to: { url: 'https://x.ru/a?b=1' } })
    expect(listItemLink('qvarch://jira/ABC-1')?.to).toEqual({ url: 'qvarch://jira/ABC-1' })
  })
  it('a text — no link, a link inside a text too', () => {
    for (const t of ['123', 'один, два', 'см. https://x.ru', '[a](b) и ещё', 'www.x.ru']) expect(listItemLink(t), t).toBeUndefined()
    expect(listItemLabel('один, два')).toBe('один, два')
    expect(listItemLabel('[Док](https://d)')).toBe('Док')
  })
  it('a value to read: a list’s links by their labels', () => {
    expect(propLabel(['[Чат](qvarch://chat/room-a)', 'текст, с запятой'])).toBe('Чат, текст, с запятой')
    expect(propLabel(true)).toBe('да')
  })
})

describe('items added', () => {
  it('a typed or pasted text: an item per line, never split by a comma', () => {
    expect(listItemsFromText('a, b')).toEqual(['a, b'])
    expect(listItemsFromText(' a \r\n\n b, c \n')).toEqual(['a', 'b, c'])
    expect(listItemsFromText('   ')).toEqual([])
  })
  it('at the end, each once', () => {
    expect(withListItems(['a'], ['b', 'a', 'b', ''])).toEqual(['a', 'b'])
  })
  it('a mixed list is written and read back as it was', () => {
    const items = ['[Чат](qvarch://chat/room-a)', '123', 'текст, с запятой', '[[Заметка]]', 'https://x.ru']
    expect(propMap(withProp('', 'links', items)).links).toEqual(items)
  })
})
