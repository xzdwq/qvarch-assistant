import { mkdtempSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildSchema, graphql } from 'graphql'
import { HttpClient } from '../../src/main/http'
import { emptyHttpDoc, kv, newAuth, newRequest, type HttpDoc, type HttpRequest } from '../../src/shared/http'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false } }))

/** A GraphQL request run against a server that knows people by a cookie: the browser's session taken and checked. */
const SCHEMA = buildSchema('type Query { me: Me  secret: String  fails: String } type Me { user: User } type User { id: ID name: String } type Mutation { change: String }')
let server: Server
let url = ''
let seen: Array<{ cookie?: string; auth?: string; origin?: string; op?: string }> = []
let mode: 'usual' | '401' = 'usual'
const bodyOf = (req: IncomingMessage) => new Promise<string>((ok) => {
  let s = ''
  req.on('data', (d) => (s += String(d))).on('end', () => ok(s))
})
beforeAll(async () => {
  server = createServer((req, res) => {
    void bodyOf(req).then(async (text) => {
      const b = JSON.parse(text) as { query: string; operationName?: string }
      seen.push({ cookie: req.headers.cookie, auth: req.headers.authorization, origin: req.headers.origin, op: b.operationName })
      const known = req.headers.cookie?.includes('sid=good')
      if (mode === '401' && !known) return void res.writeHead(401).end('{}')
      const rootValue = { me: { user: known ? { id: '1', name: 'Анна' } : null }, secret: 'тайна', change: 'ok', fails: () => { throw new Error('сломано') } }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(await graphql({ schema: SCHEMA, source: b.query, operationName: b.operationName, rootValue })))
    })
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/graphql`
})
afterAll(() => void server.close())
beforeEach(() => ((seen = []), (mode = 'usual')))

const client = (cookie: string) => new HttpClient(mkdtempSync(join(tmpdir(), 'qa-gql-')), { cookies: () => Promise.resolve(cookie) })
const ask = (text = 'query Secret { secret }', more: Partial<HttpRequest> = {}): HttpRequest => ({ ...newRequest('G'), method: 'POST', url, auth: newAuth('none'), body: { mode: 'graphql', text, rawType: '', rows: [] }, ...more })
const run = (http: HttpClient, r: HttpRequest, doc: HttpDoc = emptyHttpDoc()) => http.run(r, doc)

describe('a GraphQL request run', () => {
  it('goes in the browser’s name, the person checked first — once while it is fresh', async () => {
    const http = client('sid=good')
    const out = await run(http, ask())
    expect(out).toMatchObject({ session: { who: 'Анна' }, response: { status: 200 } })
    expect(out.response!.body).toContain('тайна')
    expect(seen.at(-1)).toMatchObject({ cookie: 'sid=good', origin: new URL(url).origin, op: 'Secret' })
    expect(seen.at(-2)!.op).toBe('AuthCheck')
    seen = []
    await run(http, ask())
    expect(seen.map((s) => s.op)).toEqual(['Secret'])
  })
  it('no one signed in, a session over, a 401 — not sent, the address to sign in at', async () => {
    for (const [cookie, words] of [['', /нет входа/], ['sid=old', /закончился/]] as const) {
      seen = []
      const out = await run(client(cookie), ask())
      expect(out.error).toMatch(words)
      expect(out.signIn).toBe(new URL(url).origin)
      expect(out.response).toBeUndefined()
      expect(seen.map((s) => s.op)).not.toContain('Secret')
    }
    mode = '401'
    expect((await run(client('sid=old'), ask())).signIn).toBeTruthy()
  })
  it('an authorization of its own, or the browser refused, — sent as it is, no check', async () => {
    const own = await run(client('sid=good'), ask(undefined, { auth: { ...newAuth('bearer'), token: 't' } }))
    expect(own.session).toBeUndefined()
    expect(seen).toEqual([{ auth: 'Bearer t', op: 'Secret' }])
    seen = []
    await run(client('sid=good'), ask(undefined, { headers: [kv('X-Api-Key', 'k')] }))
    await run(client('sid=good'), ask(undefined, { options: { cookies: false } }))
    expect(seen).toEqual([{ op: 'Secret' }, { op: 'Secret' }])
  })
  it('the schema is asked for by anyone', async () => {
    const out = await run(client(''), ask('query I { __schema { queryType { name } } }'))
    expect(out.response!.status).toBe(200)
    expect(seen.map((s) => s.op)).toEqual(['I'])
  })
  it('the errors of a 200 answer are the run’s; GET is refused; a broken text never goes', async () => {
    const out = await run(client('sid=good'), ask('query F { fails }'))
    expect(out.answerErrors).toEqual(['сломано (fails)'])
    seen = []
    expect((await run(client(''), ask(undefined, { method: 'GET', options: { cookies: false } }))).error).toMatch(/методом POST/)
    expect((await run(client(''), ask('{ a'))).error).toMatch(/строка 1/)
    expect(seen).toEqual([])
  })
  it('a protected environment: a query a script turned into a mutation still asks', async () => {
    const doc: HttpDoc = { ...emptyHttpDoc(), vars: [kv('what', 'query Q { secret }')], envs: [{ id: 'e', name: 'Бой', vars: [], protected: true }], env: 'e' }
    const http = client('sid=good')
    expect((await run(http, ask('{{what}}'), doc)).response!.status).toBe(200)
    const turned = await run(http, ask('{{what}}', { pre: { requests: [], script: "qa.set('what', 'mutation M { change }')" } }), doc)
    expect(turned.needsYes).toMatch(/защищено/)
    expect(turned.response).toBeUndefined()
  })
})
