import { describe, expect, it } from 'vitest'
import { newRequest, stopReason, type HttpRunResult } from '../../src/shared/http'
import { FEED_LIMITS, feedBody, FeedKeeper, isEventStream, SseParser, type SseEvent } from '../../src/shared/httpFeed'
import { toFetchCode, toPythonCode } from '../../src/shared/httpCode'
import { httpOutline, httpRequestText, httpRunText, upsertHttpRequest } from '../../src/renderer/src/app/http/agentRequest'
import { changesData } from '../../src/shared/httpGuard'
import { streamLimitOf } from '../../src/shared/httpOptions'
import { autoMessages, httpUrlOf, isSocketRequest, protocolList, socketText } from '../../src/shared/httpSocket'

const read = (...pieces: string[]): SseEvent[] => {
  const p = new SseParser()
  return [...pieces.flatMap((x) => p.push(x)), ...p.end()]
}

describe('an event stream read', () => {
  it('names, ids, several lines of data; comments and unknown fields passed by', () => {
    expect(read(': hi\n\nevent: add\nid: 7\ndata: a\ndata:b\nretry: 10\nfoo: x\n\ndata: next\n\n')).toEqual([{ event: 'add', id: '7', data: 'a\nb' }, { id: '7', data: 'next' }])
  })
  it('the same however it is cut into pieces and whatever ends its lines', () => {
    const want = [{ event: 'e', data: '1' }, { data: '2' }]
    for (const eol of ['\n', '\r', '\r\n']) {
      const text = `event: e${eol}data: 1${eol}${eol}data: 2${eol}${eol}`
      expect(read(text)).toEqual(want)
      expect(read(...text)).toEqual(want)
    }
  })
  it('a mark at the start; an event with no data is none; one broken off is shown', () => {
    expect(read('\uFEFFdata: x\n\n')).toEqual([{ data: 'x' }])
    expect(read('event: ping\n\ndata\n\n')).toEqual([{ data: '' }])
    expect(read('data: half')).toEqual([{ data: 'half' }])
  })
  it('its type, parameters or not', () => {
    expect(isEventStream('Text/Event-Stream; charset=utf-8')).toBe(true)
    expect(isEventStream('application/json')).toBe(false)
    expect(isEventStream(null)).toBe(false)
  })
})

describe('what is kept of a feed', () => {
  const m = (text: string, dir: 'in' | 'out' = 'in') => ({ at: 1, dir, text, size: text.length })
  it('the latest messages, their numbers their own; what came — the body', () => {
    const k = new FeedKeeper('ws')
    for (let i = 1; i <= FEED_LIMITS.messages + 5; i++) k.add(m(String(i)))
    const f = k.feed({ ended: 'limit' })
    expect(f).toMatchObject({ dropped: 5, ended: 'limit' })
    expect(f.messages).toHaveLength(FEED_LIMITS.messages)
    expect(f.messages[0].n).toBe(6)
    const two = new FeedKeeper('ws')
    two.add(m('ask', 'out'))
    two.add(m('a'))
    two.add(m('b'))
    expect(feedBody(two.feed())).toBe('a\nb')
  })
  it('within the characters; the last one always; a gap in the numbers — dropped ones', () => {
    const k = new FeedKeeper('sse')
    k.add(m('x'.repeat(FEED_LIMITS.chars)))
    k.add(m('y'))
    expect(k.feed().messages.map((x) => x.text)).toEqual(['y'])
    const w = new FeedKeeper('sse')
    w.take({ ...m('late'), n: 10 })
    expect(w.feed().dropped).toBe(9)
  })
  it('a broken connection stops a chain, a limit does not', () => {
    const out = (ended: 'error' | 'limit'): HttpRunResult => ({ hasResult: false, logs: [], vars: {}, chain: [], response: { status: 200, statusText: '', headers: [], body: '', time: 1, size: 0, url: '', feed: { kind: 'sse', messages: [], dropped: 0, ended } } })
    expect(stopReason('error', out('error'))).toContain('оборвалось')
    expect(stopReason('error', out('limit'))).toBeUndefined()
  })
})

describe('a socket request in an agent’s hands and as code', () => {
  const made = () => upsertHttpRequest({ items: [] }, { name: 'S', url: 'wss://{{host}}/x', socket: { protocols: ['v1'], messages: [{ hi: 1 }, { text: 'later', auto: false }] } })
  it('its messages: an object — its JSON, sent at once unless said otherwise; read back', () => {
    expect(made().socket).toEqual({ protocols: 'v1', messages: [{ text: '{"hi":1}', auto: true }, { text: 'later', auto: false }] })
    expect(httpRequestText(made())).toContain('вручную: later')
    expect(httpOutline({ items: [made()], vars: [] })).toContain('- WS S')
  })
  it('a run — its messages, not its raw body', () => {
    const feed = { kind: 'ws' as const, dropped: 0, ended: 'limit' as const, note: '10 с', messages: [{ n: 1, at: 1, dir: 'out' as const, text: 'a', size: 1 }, { n: 2, at: 1, dir: 'in' as const, text: 'b', size: 1 }] }
    const text = httpRunText({ hasResult: false, logs: [], vars: {}, chain: [], response: { status: 101, statusText: '', headers: [], body: 'RAW', time: 1, size: 1, url: '', feed } })
    expect(text).toContain('Сообщения WebSocket: 2; достигнут предел: 10 с\n  ↑ a\n  ↓ b')
    expect(text).not.toContain('RAW')
  })
  it('written as code: the address and the messages filled', () => {
    const r = made()
    expect(toFetchCode(r, { host: 'h' })).toContain('new WebSocket("wss://h/x", ["v1"]')
    expect(toFetchCode(r, { host: 'h' })).toContain('socket.send("{\\"hi\\":1}")')
    expect(toPythonCode(r, { host: 'h' })).toContain('subprotocols=["v1"]')
  })
})

describe('a socket request', () => {
  it('known by its address, a variable’s too; its cookies — by the HTTP one', () => {
    expect(isSocketRequest({ url: ' WSS://a/b' }, {})).toBe(true)
    expect(isSocketRequest({ url: '{{host}}/b' }, { host: 'ws://a' })).toBe(true)
    expect(isSocketRequest({ url: 'https://a' }, {})).toBe(false)
    expect(httpUrlOf('wss://a/b')).toBe('https://a/b')
  })
  it('its messages filled: inside JSON escaped, a text as it is', () => {
    expect(socketText('{"a":"{{x}}"}', { x: 'q"' })).toBe('{"a":"q\\""}')
    expect(socketText('say {{x}}', { x: 'q"' })).toBe('say q"')
    expect(protocolList('a, b,,a')).toEqual(['a', 'b'])
  })
  it('changes data only by what it sends itself, whatever its method', () => {
    const r = { ...newRequest('s'), url: 'wss://a', method: 'POST' as const }
    expect(changesData(r, {})).toBe(false)
    const talks = { ...r, socket: { protocols: '', messages: [{ text: 'x', auto: true }, { text: 'y', auto: false }, { text: ' ', auto: true }] } }
    expect(autoMessages(talks)).toEqual(['x'])
    expect(changesData(talks, {})).toBe(true)
  })
  it('the stream’s limits: whole numbers within bounds', () => {
    expect(streamLimitOf('streamMax', '3.4')).toBe(3)
    expect(streamLimitOf('streamSec', 99999)).toBe(3600)
    expect(streamLimitOf('streamSec', '')).toBeUndefined()
  })
})
