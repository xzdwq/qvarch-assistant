import { describe, expect, it } from 'vitest'
import { chatLink, linksIn, parseChatLink, relinked } from '../../src/shared/notebook/links'
import { resolveWiki } from '../../src/shared/vault'

const FILES = ['Работа/План.md', 'Работа/Итоги.md', 'Архив/План.md', 'Заметки.md']

describe('links follow a renamed note', () => {
  it('by name — the new name, by path — the new path; section and label kept; code blocks untouched', () => {
    const text = 'См. [[Итоги]], [[Итоги#Цифры|цифры]] и [[Работа/Итоги]].\n```md\n[[Итоги]]\n```\n![[.images/x.png]]'
    const out = relinked(text, new Map([['Работа/Итоги.md', 'Работа/Сводка.md']]), FILES, resolveWiki)
    expect(out).toBe('См. [[Сводка]], [[Сводка#Цифры|цифры]] и [[Работа/Сводка]].\n```md\n[[Итоги]]\n```\n![[.images/x.png]]')
  })
  it('a link to another note of the same name is left; nothing to change — none', () => {
    expect(relinked('[[Архив/План]]', new Map([['Работа/План.md', 'Работа/План2.md']]), FILES, resolveWiki)).toBeUndefined()
    expect(relinked('нет ссылок', new Map([['Заметки.md', 'Новое.md']]), FILES, resolveWiki)).toBeUndefined()
  })
})

describe('a chat’s link', () => {
  it('its own id only: written, read back, found in a text — in a Markdown link or bare', () => {
    const md = chatLink('room-123', 'План [работ]')
    expect(md).toBe('[План работ](qvarch://chat/room-123)')
    expect(parseChatLink('qvarch://chat/room-123')).toBe('room-123')
    expect(parseChatLink('qvarch://chat/C:\\x')).toBeUndefined()
    expect(linksIn(`см. ${md}`)).toEqual([{ kind: 'chat', raw: md, target: 'qvarch://chat/room-123', label: 'План работ' }])
    expect(linksIn('вот qvarch://chat/abcd-1234 тут')).toEqual([{ kind: 'chat', raw: 'qvarch://chat/abcd-1234', target: 'qvarch://chat/abcd-1234' }])
  })
})
