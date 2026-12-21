import { describe, expect, it } from 'vitest'
import { chatDocTabs, docFacts } from '../../src/shared/agent/chatDocTabs'

const files = ['Проект/План.md', 'Проект/Тест 10.md', 'Проект/Тест 2.md', 'Проект/картинка.png', 'Другое/Заметки.md', 'Корень.md']

const one = (doc: string) => ({ docs: [doc], folders: [] })
const text = (t: string) => () => t

describe('a chat’s documents as tabs', () => {
  it('the notes given first, then the notes they link to, each once', () => {
    const tabs = chatDocTabs(one('Проект/План.md'), files, text('См. [[Заметки]] и [[Тест 2]], ещё раз [[Заметки]]; [[Нет такой]]'))
    expect(tabs).toEqual([
      { path: 'Проект/План.md', kind: 'doc' },
      { path: 'Другое/Заметки.md', kind: 'link' },
      { path: 'Проект/Тест 2.md', kind: 'link' },
    ])
  })
  it('several notes and a folder: the notes, then the folder’s notes by name (numbers as numbers), no pictures', () => {
    const tabs = chatDocTabs({ docs: ['Корень.md', 'Проект/План.md'], folders: ['Проект'] }, [...files, 'Проект/Архив/Глубже.md'], text(''))
    expect(tabs.map((t) => [t.path, t.kind])).toEqual([
      ['Корень.md', 'doc'],
      ['Проект/План.md', 'doc'],
      ['Проект/Архив/Глубже.md', 'folder'],
      ['Проект/Тест 2.md', 'folder'],
      ['Проект/Тест 10.md', 'folder'],
    ])
  })
  it('the note the chat was made in comes first, its links too; given again — once', () => {
    const tabs = chatDocTabs({ home: 'Проект/План.md', docs: ['Проект/План.md', 'Корень.md'], folders: [] }, files, (p) => (p === 'Проект/План.md' ? '[[Заметки]]' : ''))
    expect(tabs.map((t) => [t.path, t.kind])).toEqual([
      ['Проект/План.md', 'home'],
      ['Корень.md', 'doc'],
      ['Другое/Заметки.md', 'link'],
    ])
  })
  it('a big folder — at most the limit', () => {
    const many = Array.from({ length: 50 }, (_, i) => `P/N${i}.md`)
    expect(chatDocTabs({ docs: [], folders: ['P'] }, many, text(''), 10)).toHaveLength(10)
  })
  it('links inside code blocks are not links', () => {
    expect(chatDocTabs(one('Корень.md'), files, text('```\n[[Заметки]]\n```')).map((t) => t.kind)).toEqual(['doc'])
  })
})

describe('a document’s facts', () => {
  it('lines, words, letters, headings, links', () => {
    expect(docFacts('# Тест\nОткрыть сайт [[План]]\n## Шаг 2')).toEqual({ lines: 3, words: 6, chars: 37, headings: 2, links: 1 })
    expect(docFacts('')).toEqual({ lines: 0, words: 0, chars: 0, headings: 0, links: 0 })
  })
})
