import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_HTTP_SETTINGS, emptyHttpDoc, kv, newRequest, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import { HISTORY_LIMITS } from '../../src/shared/httpAnswer'

let encrypts = true
vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => encrypts,
    encryptString: (s: string) => Buffer.from(`enc:${s}`),
    decryptString: (b: Buffer) => b.toString().replace(/^enc:/, ''),
  },
}))
const { HttpClient } = await import('../../src/main/http')

let dir = ''
let sent: RequestInit[] = []
let reply: () => Response = () => new Response('')
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'http-history-'))
  encrypts = true
  sent = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
    sent.push(init)
    return reply()
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})
function setup(o: Partial<HttpRequest> = {}, history?: boolean): { http: InstanceType<typeof HttpClient>; req: HttpRequest; doc: HttpDoc } {
  const req = { ...newRequest('R'), url: 'https://h.test/x', ...o }
  const doc = { ...emptyHttpDoc(), items: [req], ...(history === undefined ? {} : { settings: { ...DEFAULT_HTTP_SETTINGS, history } }) }
  return { http: new HttpClient(dir), req, doc }
}
const files = () => (existsSync(join(dir, 'http-history')) ? readdirSync(join(dir, 'http-history'), { recursive: true }).map(String).filter((f) => f.endsWith('.bin')) : [])

describe('the history of answers', () => {
  it('kept by default, encrypted, read back after a restart byte for byte', async () => {
    const bytes = new Uint8Array([0, 255, 1, 200, 13, 10])
    reply = () => new Response(bytes, { headers: { 'content-type': 'image/png' } })
    const { http, req, doc } = setup()
    const out = await http.run(req, doc)
    expect(out.response).toMatchObject({ binary: true, size: 6 })
    const again = new HttpClient(dir)
    const [item] = again.history.list(req.id)
    expect(item).toMatchObject({ status: 200, method: 'GET', size: 6 })
    expect([...again.history.bytes(req.id, item.id)]).toEqual([...bytes])
    expect(again.kept(req.id, item.id)?.response?.status).toBe(200)
    expect(readFileSync(join(dir, 'http-history', files()[0])).includes('h.test')).toBe(false)
  })
  it('off, a request of no collection, no encryption — nothing written; the bytes can still be saved', async () => {
    reply = () => new Response('hi')
    const off = setup({}, false)
    const out = await off.http.run(off.req, off.doc)
    expect(off.http.history.bytes(off.req.id, out.response!.raw!).toString()).toBe('hi')
    const { http, req, doc } = setup()
    await http.run({ ...req, id: 'other' }, doc)
    encrypts = false
    await http.run(req, doc)
    expect(files()).toEqual([])
  })
  it('the last ones of a request only; cleared — by the request, then all', async () => {
    reply = () => new Response('x')
    const { http, req, doc } = setup()
    for (let i = 0; i < HISTORY_LIMITS.perRequest + 3; i++) await http.run(req, doc)
    expect(http.history.list(req.id)).toHaveLength(HISTORY_LIMITS.perRequest)
    http.history.clear(req.id)
    expect(http.history.list(req.id)).toEqual([])
    await http.run(req, doc)
    http.history.clear()
    expect(existsSync(join(dir, 'http-history'))).toBe(false)
  })
  it('a big answer is kept by its beginning: shown cut, never saved as if whole', async () => {
    reply = () => new Response('a'.repeat(HISTORY_LIMITS.answerBytes + 10))
    const { http, req, doc } = setup()
    await http.run(req, doc)
    const again = new HttpClient(dir)
    const [item] = again.history.list(req.id)
    expect(again.kept(req.id, item.id)?.response?.body).toMatch(/…\(обрезано\)$/)
    expect(() => again.history.bytes(req.id, item.id)).toThrow(/только начало/)
  })
  it('a run that got no answer is kept with its error; an id never leaves the folder', async () => {
    reply = () => {
      throw new Error('down')
    }
    const { http, req, doc } = setup()
    await http.run(req, doc)
    expect(http.history.list(req.id)[0].error).toMatch(/down/)
    expect(() => http.history.bytes('..', 'http')).toThrow()
    http.history.clear('..')
    expect(existsSync(dir)).toBe(true)
  })
})

describe('files and checks of a request', () => {
  it('a file in a form and as the body, by its path with variables', async () => {
    reply = () => new Response('{}')
    const path = join(dir, 'a.json')
    writeFileSync(path, '{"n":1}')
    const form = setup({ method: 'POST', body: { mode: 'form', text: '', rawType: '', rows: [kv('t', 'x'), { ...kv('f', '{{dir}}/a.json'), file: true }] } })
    form.doc.vars = [kv('dir', dir)]
    expect((await form.http.run(form.req, form.doc)).error).toBeUndefined()
    const f = (sent[0].body as FormData).get('f') as File
    expect([f.name, f.type, await f.text()]).toEqual(['a.json', 'application/json', '{"n":1}'])
    const whole = setup({ method: 'PUT', body: { mode: 'file', text: '', rawType: '', rows: [], file: path } })
    await whole.http.run(whole.req, whole.doc)
    expect(await (sent[1].body as Blob).text()).toBe('{"n":1}')
  })
  it('no file — told, nothing sent', async () => {
    const { http, req, doc } = setup({ method: 'POST', body: { mode: 'file', text: '', rawType: '', rows: [], file: join(dir, 'gone') } })
    expect((await http.run(req, doc)).error).toMatch(/Файл не найден/)
    expect(sent).toEqual([])
  })
  it('checks are made before the script over the answer; a pattern without end is cut off', async () => {
    reply = () => new Response('a'.repeat(40) + '!')
    const base = { on: true, path: '' }
    const { http, req, doc } = setup({ post: 'throw new Error("x")', checks: [{ ...base, what: 'status', op: 'is', value: '2xx' }, { ...base, what: 'body', op: 'matches', value: '^(a+)+$' }] })
    const out = await http.run(req, doc)
    expect(out.checks?.map((c) => c.ok)).toEqual([true, false])
    expect(out.error).toMatch(/x/)
  })
})
