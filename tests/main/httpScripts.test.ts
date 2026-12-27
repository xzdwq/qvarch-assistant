import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyHttpDoc, newFolder, newRequest, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import type { ChainStep } from '../../src/shared/httpChainPlan'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false } }))
const { HttpClient } = await import('../../src/main/http')

let dir = ''
const sent: Array<{ method: string; url: string; body?: string }> = []
let answers: Array<() => Response> = []
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'http-scripts-'))
  sent.length = 0
  answers = []
  vi.stubGlobal('fetch', async (url: string, o: { method: string; body?: string }) => {
    sent.push({ method: o.method, url: String(url), body: o.body && String(o.body) })
    return answers.shift()?.() ?? new Response(JSON.stringify({ url: String(url), n: sent.length }), { status: 200, headers: { 'content-type': 'application/json' } })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})
const req = (name: string, more: Partial<HttpRequest> = {}): HttpRequest => ({ ...newRequest(name), url: `https://a.test/${name}`, ...more })
const docOf = (items: HttpDoc['items'], more: Partial<HttpDoc> = {}): HttpDoc => ({ ...emptyHttpDoc(), items, ...more })
const pre = (script: string) => ({ pre: { requests: [], script } })

describe('scripts that work with requests', () => {
  it('a request run by a script: its own scripts too, its answer back, its variables on', async () => {
    const login = req('login', { post: "qa.set('token', 'T' + res.json().n)" })
    const r = req('main', { ...pre("const a = await qa.run('login'); qa.set('st', a.status)"), url: 'https://a.test/main/{{token}}/{{st}}' })
    const out = await new HttpClient(dir).run(r, docOf([login, r]))
    expect(out.error).toBeUndefined()
    expect(sent.map((s) => s.url)).toEqual(['https://a.test/login', 'https://a.test/main/T1/200'])
    expect(out.chain.map((c) => c.name)).toEqual(['login'])
    expect(out.vars).toEqual({ token: 'T1', st: '200' })
  })
  it('a request of its own: a JSON body; a wait', async () => {
    const r = req('main', { post: "await qa.wait(5); const a = await qa.send({ url: 'https://b.test/', method: 'post', body: { a: 1 } }); return a.json().n" })
    const out = await new HttpClient(dir).run(r, docOf([r]))
    expect(out.result).toBe(2)
    expect(sent[1]).toMatchObject({ method: 'POST', url: 'https://b.test/', body: '{"a":1}' })
  })
  it('a circle of requests is said, not gone round', async () => {
    const r = req('me', pre("await qa.run('me')"))
    const out = await new HttpClient(dir).run(r, docOf([r]))
    expect(out.error).toMatch(/круг/)
  })
  it('a script that throws, one that does not end by itself', async () => {
    const client = new HttpClient(dir)
    expect((await client.run(req('a', pre("throw new Error('нет')")), docOf([]))).error).toMatch(/нет/)
    expect((await client.run(req('b', pre('await qa.run("nope")')), docOf([]))).error).toMatch(/нет запроса «nope»/)
    expect(sent).toHaveLength(0)
  })
  it('Postman’s way: variables, tests, expect, a request of its own', async () => {
    const post = `
      const data = pm.response.json()
      pm.test('статус', () => pm.response.to.have.status(200))
      pm.test('число', () => pm.expect(data.n).to.equal(5))
      pm.environment.set('n', data.n)
      pm.sendRequest('https://b.test/', (err, res) => { pm.variables.set('code', res.code) })`
    const out = await new HttpClient(dir).run(req('a', { post }), docOf([]))
    expect(out.error).toBeUndefined()
    expect(out.checks?.map((c) => [c.label, c.ok])).toEqual([['статус', true], ['число', false]])
    expect(out.vars).toMatchObject({ n: '1', code: '200' })
  })
})

describe('a protected environment, at the sending itself', () => {
  const envs = [{ id: 'e', name: 'Бой', vars: [], protected: true }]
  it('a changing request waits for a yes — also one a script sends, even when the script catches it', async () => {
    const http = new HttpClient(dir)
    const post = req('p', { method: 'POST' })
    const sly = req('g', pre("try { await qa.send({ url: 'https://b.test/', method: 'DELETE' }) } catch {}"))
    const doc = docOf([post, sly], { envs, env: 'e' })
    expect((await http.run(post, doc)).needsYes).toMatch(/Бой/)
    expect((await http.run(sly, doc)).needsYes).toMatch(/DELETE/)
    expect(sent).toHaveLength(0)
    expect(await http.chain({ ids: [post.id], stopOn: '' }, doc, {}, () => undefined)).toMatchObject({ needsYes: expect.stringMatching(/Бой/) })
    expect((await http.run(post, doc, { sure: true })).response?.status).toBe(200)
  })
})

describe('a folder’s run', () => {
  const status = (n: number) => () => new Response('{}', { status: n })
  it('for each row; its values only there; a stopped row does not stop the others when asked so', async () => {
    const a = req('a', { url: 'https://a.test/{{id}}' })
    const b = req('b', { url: 'https://a.test/b{{id}}' })
    answers = [status(200), status(200), status(500), status(200), status(200)]
    const steps: ChainStep[] = []
    const end = await new HttpClient(dir).chain({ ids: [a.id, b.id], stopOn: '5xx', rows: [{ id: '1' }, { id: '2' }, { id: '3' }], rowsGoOn: true }, docOf([{ ...newFolder('F'), children: [a, b] }]), {}, (s) => steps.push(s))
    expect(sent.map((s) => s.url.split('/').at(-1))).toEqual(['1', 'b1', '2', '3', 'b3'])
    expect(steps.map((s) => [s.row, s.index])).toEqual([[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]])
    expect(end.stopped).toContain('1 из 3')
    expect(steps.every((s) => !Object.hasOwn(s.out.vars, 'id'))).toBe(true)
  })
  it('a failed step is tried again — till it holds or the tries end', async () => {
    const a = req('a', { checks: [{ on: true, what: 'json', path: 'done', op: 'eq', value: 'true' }] })
    const body = (done: boolean) => () => new Response(JSON.stringify({ done }), { status: 200 })
    answers = [body(false), body(false), body(true)]
    const steps: ChainStep[] = []
    const plan = { ids: [a.id], stopOn: 'check', retry: { times: 3, waitSec: 0, on: 'check' } }
    expect(await new HttpClient(dir).chain(plan, docOf([a]), {}, (s) => steps.push(s))).toEqual({})
    expect(steps[0].tries).toBe(3)
    answers = [body(false), body(false)]
    const end = await new HttpClient(dir).chain({ ...plan, retry: { times: 1, waitSec: 0, on: 'check' } }, docOf([a]), {}, (s) => steps.push(s))
    expect(steps[1].tries).toBe(2)
    expect(end.stopped).toMatch(/проверка не прошла/)
  })
})
