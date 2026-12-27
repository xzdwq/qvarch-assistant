import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyHttpDoc, kv, newAuth, newFolder, newRequest, type HttpDoc, type HttpFolder } from '../../src/shared/http'
import { newOauth } from '../../src/shared/httpOauth'

/** What DPAPI cannot open now. */
let locked = false
vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(`enc:${s}`),
    decryptString: (b: Buffer) => {
      if (locked) throw new Error('locked')
      return b.toString().replace(/^enc:/, '')
    },
  },
}))
const { HttpClient } = await import('../../src/main/http')

let dir = ''
type Call = { url: string; headers: Record<string, string>; body: string }
let calls: Call[] = []
/** The sign-in server's answers to a token request, in turn (the last one goes on). */
let tokenAnswers: Array<() => Response> = []
const json = (x: unknown, status = 200) => () => new Response(JSON.stringify(x), { status })
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'http-auth-'))
  calls = []
  locked = false
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, headers: Object.fromEntries(new Headers(init.headers).entries()), body: String(init.body ?? '') })
    if (url.endsWith('openid-configuration')) return json({ token_endpoint: 'https://sso.test/token', authorization_endpoint: 'https://sso.test/auth' })()
    if (url === 'https://sso.test/token') return (tokenAnswers.length > 1 ? tokenAnswers.shift()! : tokenAnswers[0])()
    return json({ ok: 1 })()
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})
const file = () => readFileSync(join(dir, 'http.json'), 'utf8')
const asked = (url: string) => calls.filter((c) => c.url === url)
const API = 'https://api.test/x'

function collection(flow: 'client' | 'password' | 'browser' = 'client'): { doc: HttpDoc; folder: HttpFolder; reqs: ReturnType<typeof newRequest>[] } {
  const reqs = ['1', '2'].map((n) => ({ ...newRequest(n), url: API }))
  const oauth = { ...newOauth(), flow, base: 'https://sso.test', realm: 'main', clientId: 'app', clientSecret: 'hidden-secret', user: 'u', password: 'p' }
  const folder: HttpFolder = { ...newFolder('F'), auth: { ...newAuth('oauth2'), oauth }, children: reqs }
  return { doc: { ...emptyHttpDoc(), items: [folder] }, folder, reqs }
}

describe('secrets of the authorization on disk', () => {
  it('encrypted, read back whole', () => {
    const http = new HttpClient(dir)
    const { doc } = collection()
    doc.envs = [{ id: 'e', name: 'E', vars: [{ ...kv('k', 'env-secret'), secret: true }] }]
    doc.env = 'e'
    http.save(doc)
    expect(file()).not.toMatch(/hidden-secret|env-secret/)
    expect(http.load()).toMatchObject({ items: doc.items, envs: doc.envs, env: 'e' })
  })
  it('plain ones of an older file: encrypted at the first reading', () => {
    writeFileSync(join(dir, 'http.json'), JSON.stringify({ v: 1, vars: [], items: [{ ...newRequest('r'), auth: { ...newAuth('bearer'), token: 'old-plain' } }] }))
    const doc = new HttpClient(dir).load()
    expect(doc.items[0].auth?.token).toBe('old-plain')
    expect(file()).not.toContain('old-plain')
  })
  it('not readable now: shown empty, kept through a save, replaced by a new one', () => {
    const http = new HttpClient(dir)
    const r = { ...newRequest('r'), auth: { ...newAuth('bearer'), token: 'T1' } }
    http.save({ ...emptyHttpDoc(), items: [r] })
    locked = true
    const doc = http.load()
    expect(doc.items[0].auth?.token).toBe('')
    http.save(doc)
    locked = false
    expect(http.load().items[0].auth?.token).toBe('T1')
    doc.items[0].auth!.token = 'T2'
    http.save(doc)
    expect(http.load().items[0].auth?.token).toBe('T2')
  })
})

describe('an OAuth token in a run', () => {
  it('got once for requests running together, sent as Bearer, kept encrypted', async () => {
    tokenAnswers = [json({ access_token: 'AT', expires_in: 300 })]
    const http = new HttpClient(dir)
    const { doc, reqs } = collection()
    await Promise.all(reqs.map((r) => http.run(r, doc)))
    expect(asked('https://sso.test/token')).toHaveLength(1)
    expect(asked(API).map((c) => c.headers.authorization)).toEqual(['Bearer AT', 'Bearer AT'])
    expect(readFileSync(join(dir, 'http-tokens.json'), 'utf8')).not.toContain('"AT"')
    // (after a restart — the one kept)
    await new HttpClient(dir).run(reqs[0], doc)
    expect(asked('https://sso.test/token')).toHaveLength(1)
  })
  it('its end near: renewed by the refresh token; refused — got anew; the network gone — told, the refresh token kept', async () => {
    const http = new HttpClient(dir)
    const { doc, reqs } = collection('password')
    const grants = () => asked('https://sso.test/token').map((c) => new URLSearchParams(c.body).get('grant_type'))
    tokenAnswers = [json({ access_token: 'A1', expires_in: 1, refresh_token: 'R1' })]
    await http.run(reqs[0], doc)
    tokenAnswers = [() => { throw new Error('offline') }]
    expect((await http.run(reqs[0], doc)).error).toMatch(/не ответил/)
    tokenAnswers = [json({ error: 'invalid_grant' }, 400), json({ access_token: 'A2', expires_in: 300 })]
    expect((await http.run(reqs[0], doc)).error).toBeUndefined()
    expect(grants()).toEqual(['password', 'refresh_token', 'refresh_token', 'password'])
    expect(asked(API).at(-1)?.headers.authorization).toBe('Bearer A2')
  })
  it('the browser’s way: a page only when the person is here; the code exchanged', async () => {
    tokenAnswers = [json({ access_token: 'AT', expires_in: 300 })]
    const signIn = vi.fn(async (_page: string) => 'CODE')
    const http = new HttpClient(dir, { signIn })
    const { doc, reqs } = collection('browser')
    const alone = await http.run(reqs[0], doc)
    expect(alone.error).toMatch(/Нужен вход/)
    expect(alone.stage).toBe('request')
    expect(asked(API)).toHaveLength(0)
    expect((await http.run(reqs[0], doc, { runId: 'id', ask: true })).response?.status).toBe(200)
    expect(new URL(signIn.mock.calls[0][0]).searchParams.get('code_challenge_method')).toBe('S256')
    expect(new URLSearchParams(asked('https://sso.test/token')[0].body).get('code')).toBe('CODE')
  })
  it('a header set by hand wins: no token is asked for', async () => {
    const http = new HttpClient(dir)
    const { doc, reqs } = collection()
    reqs[0].headers = [kv('authorization', 'Mine')]
    await http.run(reqs[0], doc)
    expect(calls.map((c) => c.headers.authorization)).toEqual(['Mine'])
  })
  it('by hand: what is kept, forgotten', async () => {
    tokenAnswers = [json({ access_token: 'AT', expires_in: 300 })]
    const http = new HttpClient(dir)
    const { doc, folder } = collection()
    const oauth = folder.auth!.oauth!
    expect(await http.token('state', oauth, doc)).toBeUndefined()
    expect((await http.token('get', oauth, doc))?.expires).toBeGreaterThan(Date.now())
    expect(await http.token('state', oauth, { ...doc, envs: [{ id: 'e', name: 'E', vars: [] }], env: 'e' })).toBeUndefined()
    expect(await http.token('forget', oauth, doc)).toBeUndefined()
  })
})

describe('folders’ scripts and the run’s environment', () => {
  it('from the outer folder to the request; the result is the request’s own', async () => {
    const r = { ...newRequest('r'), url: 'https://api.test/{{v}}', pre: { requests: [], script: "qa.set('v', qa.get('v') + '3')" }, post: "qa.log('own'); return 7" }
    const inner: HttpFolder = { ...newFolder('in'), pre: "qa.set('v', qa.get('v') + '2')", post: "qa.log('in'); return 0", children: [r] }
    const outer: HttpFolder = { ...newFolder('out'), pre: "qa.set('v', '1')", post: "qa.log('out')", children: [inner] }
    const out = await new HttpClient(dir).run(r, { ...emptyHttpDoc(), items: [outer] })
    expect(calls[0].url).toBe('https://api.test/123')
    expect(out.logs).toEqual(['[out] out', '[in] in', '[обработка] own'])
    expect(out.result).toBe(7)
  })
  it('written into the environment it started in', async () => {
    const http = new HttpClient(dir)
    const r = { ...newRequest('r'), url: API, post: "qa.set('t', 'new')" }
    const doc: HttpDoc = { ...emptyHttpDoc(), items: [r], vars: [kv('t', 'common')], envs: [{ id: 'e', name: 'E', vars: [kv('t', 'env')] }], env: 'e' }
    http.save({ ...doc, env: undefined })
    expect((await http.run(r, doc)).env).toBe('e')
    const d = http.load()
    expect([d.vars[0].value, d.envs?.[0].vars[0].value]).toEqual(['common', 'new'])
  })
})
