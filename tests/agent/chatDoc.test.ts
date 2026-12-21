import { describe, expect, it } from 'vitest'
import { chatDocIndex, chatOfItem, chatsOfProps, withChatDoc, withoutChatDoc } from '../../src/shared/agent/chatDoc'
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
