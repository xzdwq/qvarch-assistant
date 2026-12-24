import { describe, expect, it } from 'vitest'
import { fetchSince, missedCalls, nextHandled } from '../../src/shared/agent/missedCalls'
import type { ChatMessage } from '../../src/shared/transport/chat'

const ME = 'dev-me'
const AI = `${ME}:p1`
const room = { agents: [{ id: AI, name: 'ИИ', owner: ME }] }
const msg = (seq: number, over: Partial<ChatMessage> = {}): ChatMessage => ({ room: 'r', seq, id: `m${seq}`, author: { id: ME, name: 'Я' }, text: `${seq}`, at: seq, ...over })
const call = (seq: number, over: Partial<ChatMessage> = {}) => msg(seq, { mentions: [AI], ...over })
const answer = (seq: number, to: number) => msg(seq, { agent: { id: AI, name: 'ИИ' }, reply: { seq: to, author: 'Я', text: '' } })

describe('the mark of what the agents looked at', () => {
  it('moves on message by message; never over what was missed, never back, never to a waiting one', () => {
    expect(nextHandled(undefined, 7)).toBe(7)
    expect(nextHandled(7, 8)).toBe(8)
    expect(nextHandled(7, 12)).toBe(7)
    expect(nextHandled(7, 3)).toBe(7)
    expect(nextHandled(7, 7.001)).toBe(7)
    expect(nextHandled(undefined, 7.001)).toBeUndefined()
  })
})

describe('what a room got while the app was away', () => {
  /** A server's room of `n` messages; the requests made. */
  const server = (n: number) => {
    const asked: Array<number | undefined> = []
    const page = async (before?: number) => {
      asked.push(before)
      const all = Array.from({ length: n }, (_, i) => msg(i + 1)).filter((m) => before === undefined || m.seq < before)
      return all.slice(-50)
    }
    return { page, asked }
  }
  it('longer than a page: every page back to the mark', async () => {
    const s = server(300)
    const list = await fetchSince(s.page, 170, 0)
    expect(list[0].seq).toBeLessThanOrEqual(171)
    expect(list.at(-1)!.seq).toBe(300)
    expect(list).toHaveLength(300 - list[0].seq + 1)
    expect(s.asked).toEqual([undefined, 251, 201])
  })
  it('stops at what is too old to answer and at the beginning of the room', async () => {
    expect((await fetchSince(server(300).page, 0, 240))[0].seq).toBe(201)
    expect(await fetchSince(server(20).page, 0, 0)).toHaveLength(20)
    expect(await fetchSince(server(0).page, 0, 0)).toEqual([])
  })
  it('a page that fails fails it all (the mark stays where it was)', async () => {
    let n = 0
    const s = server(300)
    await expect(fetchSince((b) => (n++ ? Promise.reject(new Error('сеть')) : s.page(b)), 100, 0)).rejects.toThrow('сеть')
  })
})

describe('the calls to answer now', () => {
  const calls = (list: ChatMessage[], over: Partial<Parameters<typeof missedCalls>[1]> = {}) =>
    [...missedCalls(list, { room, me: ME, from: 0, notBefore: 0, seen: () => false, talk: list, ...over })].map(([agent, c]) => [agent, c.message.seq, c.caller])
  it('each agent once — its latest call after the mark', () => {
    expect(calls([call(1), msg(2), call(3), msg(4)])).toEqual([[AI, 3, 'owner']])
    expect(calls([call(1), msg(2)], { from: 1 })).toEqual([])
  })
  it('not a seen one, not one too old', () => {
    expect(calls([call(1), call(2)], { seen: (m) => m.seq === 2 })).toEqual([[AI, 1, 'owner']])
    expect(calls([call(1)], { notBefore: 5 })).toEqual([])
  })
  it('an answered one is not answered twice — nor the ones before it; a call after the answer is', () => {
    expect(calls([call(1), call(2), answer(3, 2)])).toEqual([])
    expect(calls([call(1), answer(2, 1), call(3)])).toEqual([[AI, 3, 'owner']])
    // (its answer still waits to go)
    expect(calls([call(1)], { talk: [call(1), answer(1.001, 1)] })).toEqual([])
  })
})
