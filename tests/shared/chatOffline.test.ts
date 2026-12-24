import { describe, expect, it } from 'vitest'
import type { ChatMessage, ChatRoom, Outgoing } from '../../src/shared/transport/chat'
import { answeredWaiting, cacheOf, isChatCacheData, isWaitingSeq, nextWaitingSeq, replySeqFor, waitingKey, waitingMessage } from '../../src/shared/transport/chatOffline'
import { isUnanswered } from '../../src/shared/transport/protocol'
import { remoteError } from '../../src/shared/remoteError'

const me = { id: 'dev-1', name: 'Я' }
const room = (id: string, at: number, lastSeq = 3): ChatRoom => ({ id, title: id, members: [me], lastSeq, readSeq: lastSeq, last: { room: id, seq: lastSeq, id: `${id}-m`, author: me, text: 'x', at } })
const msg = (room: string, seq: number, text = 'привет'): ChatMessage => ({ room, seq, id: `${room}-${seq}`, author: me, text, at: seq })

describe('chat with no server', () => {
  it('numbers the waiting messages after the room, never as the server would', () => {
    const r = { lastSeq: 12 }
    const a = nextWaitingSeq(r, [])
    const b = nextWaitingSeq(r, [{ pseq: a }])
    expect(a).toBeGreaterThan(12)
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThan(13)
    expect(isWaitingSeq(a) && isWaitingSeq(b)).toBe(true)
    expect(isWaitingSeq(12)).toBe(false)
  })
  it('never gives a whole number however many wait', () => {
    let waiting: Array<{ pseq: number }> = []
    for (let i = 0; i < 1200; i++) waiting = [...waiting, { pseq: nextWaitingSeq({ lastSeq: 5 }, waiting) }]
    expect(waiting.every((w) => isWaitingSeq(w.pseq))).toBe(true)
    expect(new Set(waiting.map((w) => w.pseq)).size).toBe(waiting.length)
  })
  it('shows an agent answer waiting as the agent message', () => {
    const o: Outgoing = { room: 'r', clientId: 'c-1', text: 'ответ', at: 5, pseq: 3.001, agent: { id: 'dev-1:p', name: 'ИИ' }, chain: 1, reply: { seq: 3.0005, author: 'Я', text: 'вопрос' } }
    const m = waitingMessage(o, me)
    expect(m).toMatchObject({ id: 'c-1', clientId: 'c-1', seq: 3.001, agent: { name: 'ИИ' }, chain: 1, author: me })
  })
  it('sends an answer with the number its question got from the server', () => {
    const sent = new Map([[waitingKey('r', 3.001), 4], [waitingKey('other', 3.001), 9]])
    expect(replySeqFor('r', { seq: 3.001, author: 'Я', text: '' }, sent)).toBe(4)
    // (another room's message waited under the same number)
    expect(replySeqFor('other', { seq: 3.001, author: 'Я', text: '' }, sent)).toBe(9)
    expect(replySeqFor('r', { seq: 2, author: 'Я', text: '' }, sent)).toBe(2)
    // (its question forgotten over a restart: it goes without the quote)
    expect(replySeqFor('r', { seq: 3.002, author: 'Я', text: '' }, sent)).toBeUndefined()
    expect(replySeqFor('r', undefined, sent)).toBeUndefined()
  })
  it('a question whose answer waits after it is answered already; one with no answer — not', () => {
    const q = (room: string, pseq: number): Outgoing => ({ room, clientId: `${room}-${pseq}`, text: 'вопрос', pseq })
    const a: Outgoing = { room: 'r', clientId: 'a', text: 'ответ', pseq: 3.002, agent: { id: 'dev-1:p', name: 'ИИ' }, reply: { seq: 3.001, author: 'Я', text: '' } }
    expect(answeredWaiting([q('r', 3.001), a, q('r', 3.003), q('other', 3.001)]).map((o) => o.clientId)).toEqual(['r-3.001'])
  })
  it('a request the server may not have got is told apart from its refusal', () => {
    expect(isUnanswered(remoteError(new Error("Error invoking remote method 'x': Error: Сервер не ответил")))).toBe(true)
    expect(isUnanswered('Связь с сервером прервалась')).toBe(true)
    expect(isUnanswered('Нет доступа к этому чату')).toBe(false)
  })
  it('keeps the rooms with the latest talk first, within the size', () => {
    const rooms = [room('old', 1), room('new', 9)]
    const messages: Record<string, ChatMessage[]> = { old: [msg('old', 1)], new: Array.from({ length: 80 }, (_, i) => msg('new', i + 1)) }
    const c = cacheOf(rooms, (id) => messages[id] ?? [])
    expect(c.rooms.map((r) => r.id)).toEqual(['new', 'old'])
    expect(c.messages.new).toHaveLength(50)
    expect(c.messages.new[0].seq).toBe(31)
    const small = cacheOf(rooms, (id) => messages[id] ?? [], JSON.stringify([rooms[1], messages.new.slice(-50)]).length * 2 + 100)
    expect(small.rooms.map((r) => r.id)).toEqual(['new'])
    expect(isChatCacheData(c)).toBe(true)
    expect(isChatCacheData({ rooms: [{}], messages: {} })).toBe(false)
  })
})
