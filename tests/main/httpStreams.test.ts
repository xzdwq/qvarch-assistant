import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketServer, type WebSocket } from 'ws'
import { emptyHttpDoc, kv, newRequest, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import type { FeedNews } from '../../src/shared/httpFeed'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false } }))
const { HttpClient } = await import('../../src/main/http')

/** Answers that come as messages, over real connections: an event stream, a WebSocket. */
let dir = ''
let server: Server
let sockets: WebSocketServer
let host = ''
let opened: Duplex[] = []
let stream: (res: ServerResponse) => void
let talk: (ws: WebSocket) => void
let asked: { headers: Record<string, unknown>; protocols: string }

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'http-streams-'))
  stream = (res) => res.end()
  talk = () => undefined
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    stream(res)
  })
  sockets = new WebSocketServer({ noServer: true })
  opened = []
  server.on('upgrade', (req, socket, head) => {
    opened.push(socket)
    asked = { headers: req.headers, protocols: String(req.headers['sec-websocket-protocol'] ?? '') }
    if (req.url === '/closed') return void socket.end('HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\n\r\nno')
    if (req.url === '/silent') return
    sockets.handleUpgrade(req, socket, head, (ws) => talk(ws))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterEach(async () => {
  for (const s of opened) s.destroy()
  server.closeAllConnections()
  await new Promise((done) => server.close(done))
  rmSync(dir, { recursive: true, force: true })
})
const req = (path: string, more: Partial<HttpRequest> = {}): HttpRequest => ({ ...newRequest('r'), url: `http://${host}${path}`, ...more })
const ws = (path = '/', more: Partial<HttpRequest> = {}): HttpRequest => req(path, { url: `ws://${host}${path}`, ...more })
const sends = (...texts: string[]) => ({ socket: { protocols: '', messages: texts.map((text) => ({ text, auto: true })) } })
const texts = (r: { response?: { feed?: { messages: Array<{ dir: string; text: string }> } } }) => r.response?.feed?.messages.map((m) => `${m.dir}:${m.text}`)

describe('an event stream', () => {
  it('till the server closes it: its messages, its text as it came, the script over them', async () => {
    stream = (res) => res.end('event: a\ndata: {"n":1}\n\ndata: два\n\n')
    const out = await new HttpClient(dir).run(req('/', { post: 'return res.messages.map((m) => m.event || m.text)' }), emptyHttpDoc())
    expect(out.error).toBeUndefined()
    expect(out.response?.feed).toMatchObject({ kind: 'sse', dropped: 0, ended: 'server' })
    expect(texts(out)).toEqual(['in:{"n":1}', 'in:два'])
    expect(out.response?.body).toBe('event: a\ndata: {"n":1}\n\ndata: два\n\n')
    expect(out.result).toEqual(['a', 'два'])
  })
  it('an endless one no one watches ends with the time to wait — with what has come, no failure', async () => {
    stream = (res) => void res.write('data: 1\n\n')
    const out = await new HttpClient(dir).run(req('/', { options: { timeoutSec: 1 } }), emptyHttpDoc())
    expect(out.error).toBeUndefined()
    expect(out.response?.feed).toMatchObject({ ended: 'limit', note: '1 с' })
    expect(texts(out)).toEqual(['in:1'])
  })
  it('till so many messages', async () => {
    stream = (res) => void res.write('data: 1\n\ndata: 2\n\ndata: 3\n\n')
    const out = await new HttpClient(dir).run(req('/', { options: { streamMax: 2 } }), emptyHttpDoc())
    expect(texts(out)).toEqual(['in:1', 'in:2'])
    expect(out.response?.feed?.ended).toBe('limit')
  })
  it('watched: told as it comes; stopped — the script goes over what came', async () => {
    stream = (res) => void res.write('data: 1\n\n')
    const http = new HttpClient(dir)
    const news: FeedNews[] = []
    const out = await http.run(req('/', { options: { timeoutSec: 1 }, post: 'return res.messages.length' }), emptyHttpDoc(), {
      runId: 'x',
      watch: (n) => {
        news.push(n)
        if (n.messages.length) setTimeout(() => http.abort('x'), 1100)
      },
    })
    expect(news[0].head).toMatchObject({ kind: 'sse', status: 200 })
    expect(news.flatMap((n) => n.messages.map((m) => m.text))).toEqual(['1'])
    expect(out).toMatchObject({ result: 1, response: { feed: { ended: 'stopped' } } })
  })
  it('a connection broken on the way: what came is there', async () => {
    stream = (res) => {
      res.write('data: 1\n\n')
      setTimeout(() => res.destroy(), 50)
    }
    const out = await new HttpClient(dir).run(req('/'), emptyHttpDoc())
    expect(out.error).toBeUndefined()
    expect(texts(out)).toEqual(['in:1'])
    expect(out.response?.feed?.ended).toBe('error')
  })
  it('a chain is stopped as a whole', async () => {
    const http = new HttpClient(dir)
    stream = (res) => {
      res.write('data: 1\n\n')
      setTimeout(() => http.abort('c'), 50)
    }
    const items = [req('/')]
    expect(await http.chain({ ids: [items[0].id], stopOn: 'error' }, { ...emptyHttpDoc(), items }, { runId: 'c' }, () => {})).toEqual({ stopped: 'Прервано' })
  })
})

describe('a WebSocket', () => {
  it('opened, its messages sent filled, the answers gathered till the server closes', async () => {
    talk = (s) => s.on('message', (d) => (s.send(`echo ${String(d)}`), s.close(1008, 'enough')))
    const doc = { ...emptyHttpDoc(), vars: [kv('t', 'tok"')] }
    const out = await new HttpClient(dir).run(ws('/', { ...sends('{"t":"{{t}}"}'), headers: [kv('X-A', '1'), kv('Sec-WebSocket-Key', 'old')] }), doc)
    expect(out.error).toBeUndefined()
    expect(asked.headers['x-a']).toBe('1')
    expect(asked.headers['sec-websocket-key']).not.toBe('old')
    expect(out.response).toMatchObject({ status: 101, body: 'echo {"t":"tok\\""}', feed: { kind: 'ws', ended: 'server', note: 'код 1008 enough' } })
    expect(texts(out)).toEqual(['out:{"t":"tok\\""}', 'in:echo {"t":"tok\\""}'])
  })
  it('subprotocols offered; bytes shown by their beginning', async () => {
    talk = (s) => (s.send(Buffer.from([1, 2, 255])), s.close())
    const out = await new HttpClient(dir).run(ws('/', { socket: { protocols: 'v1, v2', messages: [] } }), emptyHttpDoc())
    expect(asked.protocols).toBe('v1,v2')
    expect(out.response?.feed?.messages[0]).toMatchObject({ text: '01 02 ff', binary: true, size: 3 })
    expect(out.response?.feed?.note).toBeUndefined()
  })
  it('written to by hand while it is open; stopped — ends with what has come', async () => {
    talk = (s) => s.on('message', (d) => s.send(String(d).toUpperCase()))
    const http = new HttpClient(dir)
    const run = http.run(ws(), { ...emptyHttpDoc(), vars: [kv('w', 'hi')] }, {
      runId: 'x',
      watch: (n) => {
        if (n.head) http.say('x', '{{w}}', false)
        if (n.messages.some((m) => m.dir === 'in')) http.abort('x')
      },
    })
    const out = await run
    expect(texts(out)).toEqual(['out:hi', 'in:HI'])
    expect(out.response?.feed?.ended).toBe('stopped')
    expect(() => http.say('x', 'late', false)).toThrow(/закрыто/)
  })
  it('a protected environment: a yes for what it sends itself, one yes for what is sent by hand', async () => {
    const doc: HttpDoc = { ...emptyHttpDoc(), envs: [{ id: 'live', name: 'Живой', vars: [], protected: true }], env: 'live' }
    const http = new HttpClient(dir)
    expect((await http.run(ws('/', sends('x')), doc)).needsYes).toContain('WS «r»')
    const said: unknown[] = []
    talk = (s) => s.on('message', () => s.close())
    await http.run(ws(), doc, { runId: 'x', watch: (n) => void (n.head && said.push(http.say('x', 'a', false), http.say('x', 'a', true), http.say('x', 'b', false))) })
    expect(said).toEqual([expect.stringContaining('защищено'), undefined, undefined])
  })
  it('refused — the server’s answer; silent — the time is over; nobody there — said', async () => {
    const http = new HttpClient(dir)
    expect((await http.run(ws('/closed'), emptyHttpDoc())).response).toMatchObject({ status: 401, body: 'no' })
    expect((await http.run(ws('/silent', { options: { timeoutSec: 1 } }), emptyHttpDoc())).error).toBe('Нет ответа за 1 с')
    expect((await http.run(req('/', { url: 'ws://127.0.0.1:1/' }), emptyHttpDoc())).error).toContain('Соединение не открыто')
  })
  it('the browser’s cookies — by the HTTP address, with where they are from', async () => {
    talk = (s) => s.close()
    let by = ''
    const http = new HttpClient(dir, { cookies: (url) => ((by = url), Promise.resolve('a=1')) })
    await http.run(ws('/x', { options: { cookies: true } }), emptyHttpDoc())
    expect(by).toBe(`http://${host}/x`)
    expect(asked.headers).toMatchObject({ cookie: 'a=1', origin: `http://${host}` })
  })
})
