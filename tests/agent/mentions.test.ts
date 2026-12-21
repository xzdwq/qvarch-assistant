import { describe, expect, it } from 'vitest'
import { MENTION_KIND_RULES, mentionMatches, noteMention, type MentionItem } from '../../src/shared/agent/mentionSources'
import { turnPlaces } from '../../src/shared/agent/places'

const member = (label: string): MentionItem => ({ kind: 'member', id: label, label })

describe('«@» sources', () => {
  it('members start as typed; notes may contain it, the starting ones first', () => {
    expect(mentionMatches('member', [member('Анна'), member('Жанна')], 'ан').map((i) => i.label)).toEqual(['Анна'])
    const notes = ['дела/План.md', 'Отчёт план.md', 'Разное.md'].map(noteMention)
    expect(mentionMatches('note', notes, 'план').map((i) => i.label)).toEqual(['План', 'Отчёт план'])
    expect(mentionMatches('note', notes, '')).toHaveLength(3)
  })
  it('keeps to its kind’s count', () => {
    const many = Array.from({ length: 20 }, (_, i) => noteMention(`n${i}.md`))
    expect(mentionMatches('note', many, 'n')).toHaveLength(MENTION_KIND_RULES.note.max)
  })
  it('a note shows its folder; each kind puts its own text', () => {
    expect(noteMention('a/b/Заметка.md')).toEqual({ kind: 'note', id: 'a/b/Заметка.md', label: 'Заметка', hint: 'a/b' })
    expect(MENTION_KIND_RULES.note.text(noteMention('Заметка.md'))).toBe('[[Заметка]] ')
    expect(MENTION_KIND_RULES.place.text({ kind: 'place', id: 'C:\\My Work', label: 'My Work' })).toBe('"C:\\My Work" ')
    expect(MENTION_KIND_RULES.member.text(member('Анна'))).toBe('@Анна ')
  })
})

describe('turn places', () => {
  const pinned = ['C:\\work', 'D:\\docs']
  it('the chat’s folder, then the pinned ones the message names', () => {
    expect(turnPlaces('C:\\chat', pinned, 'посмотри c:\\WORK\\src')).toEqual(['C:\\chat', 'C:\\work'])
    expect(turnPlaces(undefined, pinned, 'ничего')).toEqual([])
  })
  it('a path not pinned gives nothing; the chat’s own one is not repeated', () => {
    expect(turnPlaces('C:\\work', pinned, 'E:\\secret и C:\\work')).toEqual(['C:\\work'])
  })
})
