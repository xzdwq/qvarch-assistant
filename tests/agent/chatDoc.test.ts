import { describe, expect, it } from 'vitest'
import { chatDocIndex, chatOfItem, chatsOfProps, linkItemFrom, staleChatTitles, withChatDoc, withChatTitle, withoutChatDoc } from '../../src/shared/agent/chatDoc'
import { notesWritten } from '../../src/shared/agent/touches'
import { isLinkList, propLinkOf, propMap, propsOf } from '../../src/shared/notebook/noteProps'

const a = { id: 'room-a', title: 'Проект' }
const b = { id: 'room-b', title: 'Проверка, сайт' }

describe('chats and their documents (many to many, both ways)', () => {
  it('puts the chat’s link into the note’s properties, first, once', () => {
    const once = withChatDoc('# Проект\n', a)
    expect(once.startsWith('---\nchats:\n')).toBe(true)
    expect(chatsOfProps(propMap(once))).toEqual(['room-a'])
    expect(withChatDoc(once, a)).toBe(once)
    expect(once).toContain('# Проект')
  })
  it('keeps several chats in one note, the property first among the others', () => {
    const text = '---\nstatus: draft\n---\n# Doc\n'
    const two = withChatDoc(withChatDoc(text, a), b)
    expect(propsOf(two).map((p) => p.key)).toEqual(['chats', 'status'])
    expect(chatsOfProps(propMap(two))).toEqual(['room-a', 'room-b'])
  })
  it('takes one chat away; the last one gone — the property and the empty front matter too', () => {
    const two = withChatDoc(withChatDoc('# Doc\n', a), b)
    const one = withoutChatDoc(two, 'room-a')
    expect(chatsOfProps(propMap(one))).toEqual(['room-b'])
    expect(withoutChatDoc(one, 'room-b')).toBe('# Doc\n')
    expect(withoutChatDoc('# Doc\n', 'room-x')).toBe('# Doc\n')
  })
  it('moves the old link line at the end into the property, and drops it on unbinding', () => {
    const old = '# Doc\n\ntext\n\nЧат: [Проект](qvarch://chat/room-a)\n'
    const moved = withChatDoc(old, a)
    expect(moved).not.toContain('Чат: [')
    expect(chatsOfProps(propMap(moved))).toEqual(['room-a'])
    expect(withoutChatDoc(old, 'room-a')).toBe('# Doc\n\ntext\n')
  })
  it('reads a chat from a markdown link or a bare address', () => {
    expect(chatOfItem('[x](qvarch://chat/room-1)')).toBe('room-1')
    expect(chatOfItem('qvarch://chat/room-1')).toBe('room-1')
    expect(chatOfItem('[x](https://example.com)')).toBeUndefined()
  })
  it('the property reads as a list of links (shown as links in the note’s properties)', () => {
    const v = propMap(withChatDoc(withChatDoc('', a), b)).chats
    expect(isLinkList(v)).toBe(true)
    expect((v as string[]).map((x) => propLinkOf(x)?.label)).toEqual(['Проект', 'Проверка, сайт'])
    expect(isLinkList(['plain'])).toBe(false)
    expect(isLinkList([])).toBe(false)
  })
  it('indexes each chat’s documents by the notes’ properties', () => {
    const idx = chatDocIndex([
      ['p/one.md', propMap(withChatDoc('', a))],
      ['p/two.md', propMap(withChatDoc(withChatDoc('', a), b))],
      ['p/three.md', undefined],
    ])
    expect(idx.get('room-a')).toEqual(['p/one.md', 'p/two.md'])
    expect(idx.get('room-b')).toEqual(['p/two.md'])
  })
})

describe('a chat renamed, a link typed, the notes a turn wrote', () => {
  it('a renamed chat’s link is found and written under the new title; the other links stay', () => {
    const text = withChatDoc(withChatDoc('# Т\n', { id: 'room-a', title: 'Новый чат' }), b)
    const props = propMap(text)
    expect(staleChatTitles(props, (id) => (id === 'room-a' ? 'Тест сайта' : b.title))).toEqual(['room-a'])
    expect(staleChatTitles(props, (id) => (id === 'room-a' ? 'Новый чат' : undefined))).toEqual([])
    const next = withChatTitle(text, { id: 'room-a', title: 'Тест сайта' })
    expect(propMap(next).chats).toEqual(['[Тест сайта](qvarch://chat/room-a)', '[Проверка, сайт](qvarch://chat/room-b)'])
    expect(withChatTitle(next, { id: 'room-a', title: 'Тест сайта' })).toBe(next)
  })
  it('typed into a list of links: a chat by its title or address — its link; a page — its link; a link — as it is', () => {
    const rooms = [{ id: 'room-a', title: 'Проект' }]
    expect(linkItemFrom('Проект', rooms)).toBe('[Проект](qvarch://chat/room-a)')
    expect(linkItemFrom('qvarch://chat/room-a', rooms)).toBe('[Проект](qvarch://chat/room-a)')
    expect(linkItemFrom('https://x.ru/a', rooms)).toBe('[https://x.ru/a](https://x.ru/a)')
    expect(linkItemFrom('[Док](https://d)', rooms)).toBe('[Док](https://d)')
    expect(linkItemFrom('  ', rooms)).toBeUndefined()
  })
  it('the notes a turn made or changed, each once; failed, read, deleted or moved ones — not', () => {
    const t = (tool: string, kind: string, op: string, ref: string, ok = true, gone = false) => ({ tool, kind, op, ref, ok, gone, label: '', step: 0 }) as never
    expect(
      notesWritten([
        t('note_create', 'note', 'write', 'Тесты/Сайт.md'),
        t('doc_section', 'section', 'write', 'Тесты/Сайт.md#Итог'),
        t('pw_check', 'component', 'write', 'Другое.md#pw'),
        t('note_read', 'note', 'read', 'Чтение.md'),
        t('note_write', 'note', 'write', 'Сбой.md', false),
        t('note_delete', 'note', 'write', 'Удалена.md', true, true),
      ]),
    ).toEqual(['Тесты/Сайт.md', 'Другое.md'])
  })
})
