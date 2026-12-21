import { describe, expect, it } from 'vitest'
import { titleEmoji, withTitleEmoji } from '../../src/shared/agent/chatEmoji'
import { forkTree } from '../../src/shared/agent/ownChats'

describe('titleEmoji', () => {
  it('splits a leading emoji', () => {
    expect(titleEmoji('🔍 Поиск ошибок')).toEqual({ emoji: '🔍', text: 'Поиск ошибок' })
    expect(titleEmoji('👩‍💻 Код')).toEqual({ emoji: '👩‍💻', text: 'Код' })
    expect(titleEmoji('👍🏽 Ок')).toEqual({ emoji: '👍🏽', text: 'Ок' })
    expect(titleEmoji('🇷🇺 Релиз')).toEqual({ emoji: '🇷🇺', text: 'Релиз' })
    expect(titleEmoji('❤️ Тема')).toEqual({ emoji: '❤️', text: 'Тема' })
  })
  it('leaves plain titles and emoji-only titles as they are', () => {
    expect(titleEmoji('Новый чат')).toEqual({ emoji: '', text: 'Новый чат' })
    expect(titleEmoji('1 задача')).toEqual({ emoji: '', text: '1 задача' })
    expect(titleEmoji('🔥')).toEqual({ emoji: '', text: '🔥' })
  })
  it('sets, replaces and removes the emoji', () => {
    expect(withTitleEmoji('Поиск', '🔍')).toBe('🔍 Поиск')
    expect(withTitleEmoji('🔍 Поиск', '🧪')).toBe('🧪 Поиск')
    expect(withTitleEmoji('🔍 Поиск', '')).toBe('Поиск')
  })
})

describe('forkTree', () => {
  const r = (id: string, of?: string) => ({ id, of })
  const tree = (rows: Array<{ id: string; of?: string }>) => forkTree(rows, (x) => x.id, (x) => x.of).map((t) => `${t.row.id}:${t.depth}:${t.last ? 'L' : '-'}:${t.rails.map((x) => (x ? '|' : ' ')).join('')}:${t.kids ? 'k' : ''}`)

  it('puts forks under their chat, in the list order', () => {
    expect(tree([r('b', 'a'), r('x'), r('a'), r('c', 'a'), r('d', 'b')])).toEqual(['x:0:L::', 'a:0:L::k', 'b:1:-::k', 'd:2:L:|:', 'c:1:L::'])
  })
  it('a fork of a chat not listed is a root', () => {
    expect(tree([r('f', 'gone'), r('a')])).toEqual(['f:0:L::', 'a:0:L::'])
  })
  it('a loop breaks into roots', () => {
    expect(tree([r('a', 'b'), r('b', 'a')])).toHaveLength(2)
  })
})
