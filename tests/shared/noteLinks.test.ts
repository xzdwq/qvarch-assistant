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

describe('the app’s addresses written bare', () => {
  it('a task, an event, a shared note — found as their links; a sentence’s punctuation left out', () => {
    expect(linksIn('см. qvarch://jira/AB-12.')).toEqual([{ kind: 'jira', raw: 'qvarch://jira/AB-12', target: 'qvarch://jira/AB-12' }])
    expect(linksIn('(qvarch://jira/AB-12), и всё')).toEqual([])
    expect(linksIn('событие qvarch://event/2026-12-22/e-1, потом')).toEqual([{ kind: 'event', raw: 'qvarch://event/2026-12-22/e-1', target: 'qvarch://event/2026-12-22/e-1' }])
    const doc = 'qvarch://doc/0f0e0d0c-0b0a-0908-0706-050403020100'
    expect(linksIn(`заметка ${doc}!`)).toEqual([{ kind: 'doc', raw: doc, target: doc }])
  })
  it('inside a Markdown link — once, as that link; not an address of the app — none', () => {
    expect(linksIn('[AB-12 Задача](qvarch://jira/AB-12)')).toEqual([{ kind: 'jira', raw: '[AB-12 Задача](qvarch://jira/AB-12)', target: 'qvarch://jira/AB-12', label: 'AB-12 Задача' }])
    expect(linksIn('qvarch://jira/не-ключ')).toEqual([])
  })
})
