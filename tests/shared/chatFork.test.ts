import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../../src/shared/transport/chat'
import { chatOrigin, forkHistory, forkLocalChat, forkTitle } from '../../src/shared/transport/chatFork'
import { roomOfLocal } from '../../src/shared/transport/localChat'

const me = { id: 'me', name: 'Я' }
const other = { id: 'b', name: 'Борис' }
const msg = (seq: number, over: Partial<ChatMessage> = {}): ChatMessage => ({ room: 'r', seq, id: `m${seq}`, author: me, text: `t${seq}`, at: seq * 1000, ...over })

describe('a chat forked', () => {
  it('its title says so', () => {
    expect(forkTitle('Разбор')).toBe('Разбор · форк')
    expect(forkTitle('  ')).toBe('Чат · форк')
  })
  it('one\'s own messages and agents as they were; the others\' — with their name; a file named; replies renumbered', () => {
    const h = forkHistory(
      [
        msg(5, { text: 'вопрос' }),
        msg(6, { author: other, text: 'ответ', reply: { seq: 5, author: 'Я', text: 'вопрос' } }),
        msg(7, { agent: { id: 'me:ai', name: 'ИИ' }, chain: 1, text: 'мой ИИ' }),
        msg(8, { author: other, agent: { id: 'b:ai', name: 'ИИ Бориса' }, text: 'чужой ИИ' }),
        msg(9, { text: '', attach: { kind: 'file', title: 'отчёт.pdf', data: { id: 'f', size: 1, mime: 'application/pdf' } } as never }),
        msg(10, { text: '', attach: { kind: 'value', title: 'Итог', data: 1 } }),
        msg(11, { reply: { seq: 2, author: 'Я', text: 'старое' } }),
      ],
      'me',
      new Set(['me:ai']),
    )
    expect(h.map((x) => x.text)).toEqual(['вопрос', '**Борис:** ответ', 'мой ИИ', '**ИИ Бориса:** чужой ИИ', '[📎 отчёт.pdf]', '', 't11'])
    expect(h[1].reply).toBe(1)
    expect(h[2]).toMatchObject({ agent: 'me:ai', chain: 1 })
    expect(h[3].agent).toBeUndefined()
    expect(h[4].attach).toBeUndefined()
    expect(h[5].attach).toMatchObject({ kind: 'value' })
    expect(h[6].reply).toBeUndefined()
    expect(new Set(h.map((x) => x.clientId)).size).toBe(h.length)
  })
  it('a chat kept here forked here: its messages under the new id, its agents, the source known', () => {
    let n = 0
    const c = forkLocalChat({ id: 'src', title: 'Мой', agents: [{ id: 'me:ai', name: 'ИИ', owner: 'me' }], messages: [msg(1), msg(2)], readSeq: 1 }, 'new', () => `id${++n}`)
    expect(c).toMatchObject({ id: 'new', title: 'Мой · форк', forkOf: 'src', readSeq: 2 })
    expect(c.messages.map((m) => [m.room, m.seq, m.text])).toEqual([['new', 1, 't1'], ['new', 2, 't2']])
    expect(roomOfLocal(c, me).forkOf).toBe('src')
  })
})

describe('chat origin', () => {
  const titles: Record<string, string> = { main: 'Главный', src: 'Исходный' }
  const titleOf = (id: string) => titles[id]
  it('a branch points to its main conversation, a fork to its original', () => {
    expect(chatOrigin({ parent: 'main' }, titleOf)).toMatchObject({ id: 'main', kind: 'branch', title: 'Главный' })
    expect(chatOrigin({ forkOf: 'src' }, titleOf)).toMatchObject({ id: 'src', kind: 'fork', title: 'Исходный' })
  })
  it('an origin gone is named so; no origin — none', () => {
    expect(chatOrigin({ forkOf: 'gone' }, titleOf)?.title).toBe('чат недоступен')
    expect(chatOrigin({}, titleOf)).toBeUndefined()
  })
})
