import { describe, expect, it } from 'vitest'
import { findText } from '../../src/shared/things/findText'

describe('the app-wide search’s answer in words', () => {
  it('the groups, the place and the words of a note, what the best one is tied to', () => {
    const task = { id: 'task:ABC-12', kind: 'task', title: 'ABC-12 Экспорт отчёта' }
    expect(
      findText({
        groups: [
          { kind: 'task', hits: [task], more: 0 },
          { kind: 'note', hits: [{ id: 'note:Работа/Экспорт.md', kind: 'note', title: 'Экспорт', ref: 'Работа/Экспорт.md#L10-L24', snippet: 'начало текста…' }], more: 3 },
        ],
        related: { of: task, ties: [{ hit: { id: 'http:r1', kind: 'http', title: 'POST /export' }, why: 'через заметку «Экспорт»', score: 1 }] },
      }),
    ).toBe(
      [
        'Задачи:',
        '- task:ABC-12 · ABC-12 Экспорт отчёта',
        'Заметки (ещё 3):',
        '- note:Работа/Экспорт.md · Экспорт · Работа/Экспорт.md#L10-L24 · начало текста…',
        '',
        'Связано с ABC-12 Экспорт отчёта:',
        '- http:r1 · POST /export — через заметку «Экспорт»',
      ].join('\n'),
    )
  })
  it('the places in the text of the note held to go first', () => {
    const of = { id: 'note:А/План.md', title: 'План' }
    const hits = [{ ...of, kind: 'note', ref: 'А/План.md#L3', snippet: 'надо сделать' }]
    expect(findText({ groups: [], inside: [{ of, hits, more: 2 }] })).toBe('В тексте «План» (ещё 2):\n- А/План.md#L3 · надо сделать')
  })
  it('while the index is still being read, that is said: nothing found may be not so', () => {
    const later = 'Индекс ещё обновляется после запуска: найдено может быть не всё — повтори чуть позже'
    expect(findText({ groups: [], behind: true })).toBe(`Ничего не найдено — попробуй другие слова\n\n${later}`)
    expect(findText({ groups: [{ kind: 'chat', hits: [{ id: 'chat:r', kind: 'chat', title: 'Общий' }], more: 0 }], behind: true })).toBe(`Чаты:\n- chat:r · Общий\n\n${later}`)
  })
  it('nothing found; nothing tied; a title of several lines is one line', () => {
    expect(findText({ groups: [] })).toBe('Ничего не найдено — попробуй другие слова')
    const chat = { id: 'chat:r', kind: 'chat', title: 'Раз\nдва' }
    expect(findText({ groups: [{ kind: 'chat', hits: [chat], more: 0 }], related: { of: chat, ties: [] } })).toBe('Чаты:\n- chat:r · Раз два\n\nСвязано с Раз два: ничего')
  })
})
