import { beforeEach, describe, expect, it, vi } from 'vitest'
import { infoMd, parseInfo } from '../../src/notebook/domain/blockInfo'
import { asGraphql, feedAsBody, isGraphqlText, joinGraphql, parseHttpText, publishedAnswer, splitGraphql, splitHttpText } from '../../src/notebook/blocks/http/httpText'
import { runnableKind } from '../../src/notebook/blocks/specs'
import * as engine from '../../src/notebook/engine'
import { setRunApi } from '../../src/notebook/engine/runApi'
import { scrubRun } from '../../src/notebook/engine/sharedRuns'
import { emptyHttpDoc, type HttpDoc, type HttpRequest, type HttpRunResult } from '../../src/shared/http'
import type { HttpFeed } from '../../src/shared/httpFeed'

const TEXT = 'GRAPHQL https://x.test/graphql\nX-A: 1\n\nquery Q($id: ID!) {\n  a(id: $id) { b }\n}\n\n{\n  "id": "{{ who.id }}"\n}'

describe('a GraphQL request as a block’s text', () => {
  it('head, document, variables — taken apart and put together the same', () => {
    const { head, body } = splitHttpText(TEXT)
    expect(head).toBe('GRAPHQL https://x.test/graphql\nX-A: 1')
    const parts = splitGraphql(body)
    expect(parts).toEqual({ text: 'query Q($id: ID!) {\n  a(id: $id) { b }\n}', variables: '{\n  "id": "{{ who.id }}"\n}' })
    expect(joinGraphql(head, parts)).toBe(TEXT)
    expect(parseHttpText(TEXT)).toMatchObject({ method: 'GRAPHQL', url: 'https://x.test/graphql', headers: [['X-A', '1']] })
  })
  it('a short query is not taken for variables; blank lines inside either stay in it', () => {
    expect(splitGraphql('fragment F on U { a }\n\n{ me { ...F } }')).toEqual({ text: 'fragment F on U { a }\n\n{ me { ...F } }', variables: '' })
    expect(splitGraphql('{ me { id } }').variables).toBe('')
    expect(splitGraphql('query {\n\n  a\n}\n\n{"x": 1,\n\n"y": 2}')).toEqual({ text: 'query {\n\n  a\n}', variables: '{"x": 1,\n\n"y": 2}' })
    expect(splitGraphql('query { a }\n\n{}').variables).toBe('{}')
    expect(splitGraphql('query { a }\n\n{{ vars }}').variables).toBe('{{ vars }}')
  })
  it('a blank line typed into the head does not cut it', () => {
    expect(joinGraphql('GRAPHQL https://x\n\nX-A: 1\n', { text: '{ a }', variables: '' })).toBe('GRAPHQL https://x\nX-A: 1\n\n{ a }')
    expect(joinGraphql('GRAPHQL https://x', { text: '', variables: '' })).toBe('GRAPHQL https://x')
  })
  it('turned into a plain POST and back; a plain body that is no GraphQL stays', () => {
    const post = asGraphql(TEXT, false)
    expect(parseHttpText(post)).toMatchObject({ method: 'POST', headers: [['X-A', '1'], ['Content-Type', 'application/json']] })
    expect(JSON.parse(parseHttpText(post).body)).toEqual({ query: 'query Q($id: ID!) {\n  a(id: $id) { b }\n}', variables: { id: '{{ who.id }}' } })
    const back = asGraphql(post, true)
    expect(isGraphqlText(back)).toBe(true)
    expect(splitGraphql(parseHttpText(back).body)).toEqual(splitGraphql(parseHttpText(TEXT).body))
    expect(asGraphql('https://x', true)).toBe('GRAPHQL https://x')
    expect(asGraphql(TEXT, true)).toBe(TEXT)
  })
  it('the sign-in in the info line: only the two it may be', () => {
    expect(infoMd(parseInfo('http login=browser name=x'))).toBe('http name=x login=browser')
    expect(parseInfo('http login=other').login).toBeUndefined()
  })
})

const answer = { status: 200, statusText: 'OK', headers: [] as Array<[string, string]>, body: '{"data":{"a":1}}', time: 1, size: 2, url: '' }
const httpRun = vi.fn(async (_req: HttpRequest, _doc: HttpDoc): Promise<HttpRunResult> => ({ response: answer, hasResult: false, logs: [], vars: {}, chain: [] }))
setRunApi({ runLoad: async () => undefined, runSave: async () => undefined, httpLoad: async () => emptyHttpDoc(), httpRun, httpAbort: async () => undefined, onHttpFeed: () => () => undefined } as unknown as Parameters<typeof setRunApi>[0])
beforeEach(() => httpRun.mockClear())
let n = 0
async function run(info: string, body: string) {
  const path = `t/gql${++n}.md`
  const ok = await engine.runBlockAt(path, '', { kind: runnableKind('http'), info: parseInfo(info), body, line: 1 })
  const note = engine.noteRun(path)
  return { ok, run: Object.values(note.runs)[0], value: note.ctx.x?.value as Record<string, unknown> | undefined, sent: httpRun.mock.calls[0]?.[0] }
}

describe('a note’s request run', () => {
  it('GraphQL: sent by POST as a GraphQL body; the browser’s sign-in — by itself, turned off by login=none', async () => {
    const r = await run('http name=x', 'GRAPHQL https://x.test\n\nquery { a }\n\n{"n": 1}')
    expect(r.sent).toMatchObject({ method: 'POST', body: { mode: 'graphql', text: 'query { a }', variables: '{"n": 1}' }, options: {} })
    expect(r.value).toMatchObject({ ok: true, body: { data: { a: 1 } } })
    httpRun.mockClear()
    expect((await run('http name=x login=none', 'GRAPHQL https://x.test\n\n{ a }')).sent.options).toEqual({ cookies: false })
  })
  it('a plain one takes the sign-in when asked; its time — for a stream too', async () => {
    expect((await run('http name=x login=browser timeout=5', 'GET https://x.test')).sent.options).toEqual({ cookies: true, timeoutSec: 5, streamSec: 5 })
  })
  it('no one signed in: where to sign in is kept, not told to the others of a shared note', async () => {
    httpRun.mockResolvedValueOnce({ error: 'Запрос не отправлен', signIn: 'https://x.test', hasResult: false, logs: [], vars: {}, chain: [] })
    const r = await run('http name=x', 'GRAPHQL https://x.test\n\n{ a }')
    expect(r.ok).toBe(false)
    expect(r.run.signIn).toBe('https://x.test')
    expect(scrubRun({ ...r.run, login: { host: 'x', who: 'me' } })).not.toMatchObject({ login: expect.anything() })
  })
  const feed = (over: Partial<HttpFeed>): HttpFeed => ({ kind: 'sse', dropped: 0, ended: 'server', messages: [{ n: 1, at: 1, dir: 'in', event: 'add', text: '{"token":"t"}', size: 1 }, { n: 2, at: 1, dir: 'in', text: 'plain', size: 1 }], ...over })
  it('a stream’s messages are the answer’s body: hidden and cleaned as any other', async () => {
    httpRun.mockResolvedValueOnce({ response: { ...answer, body: 'raw', feed: feed({}) }, hasResult: false, logs: [], vars: {}, chain: [] })
    const r = await run('http name=x', 'GET https://x.test')
    expect(r.value?.body).toEqual([{ event: 'add', data: { token: 't' } }, { data: 'plain' }])
    expect(r.run.response).not.toHaveProperty('feed')
    expect(r.run.stream).toContain('сообщений: 2')
    expect(JSON.stringify(scrubRun(r.run))).not.toContain('\\"t\\"')
  })
  it('a socket’s first message is the body; broken off — an error, what came is kept', async () => {
    httpRun.mockResolvedValueOnce({ response: { ...answer, status: 101, feed: feed({ kind: 'ws', ended: 'error', note: 'x' }) }, hasResult: false, logs: [], vars: {}, chain: [] })
    const r = await run('http name=x', 'wss://x.test\n\n{"hi": 1}')
    expect(r.sent.socket).toEqual({ protocols: '', messages: [{ text: '{"hi": 1}', auto: true }] })
    expect(r.ok).toBe(false)
    expect(r.run.error).toContain('оборвалось')
    expect(r.value).toMatchObject({ ok: true, status: 101 })
    expect(JSON.parse(feedAsBody(feed({ kind: 'ws' })))[0]).toMatchObject({ dir: 'in' })
    expect(publishedAnswer({ ...answer, status: 404 }).ok).toBe(false)
  })
})
