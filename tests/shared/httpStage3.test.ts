import { describe, expect, it } from 'vitest'
import { DEFAULT_HTTP_SETTINGS, emptyHttpDoc, kv, newAuth, newFolder, newRequest, type HttpDoc, type HttpResponse, type HttpRunResult } from '../../src/shared/http'
import { chainPlan, failedPlan, parseRows, stepMark } from '../../src/shared/httpChainPlan'
import { HTTP_CODE } from '../../src/shared/httpCode'
import { addExample, compareAnswers, diffText, exampleOf, EXAMPLE_LIMITS } from '../../src/shared/httpExamples'
import { guardQuestion, mayChange } from '../../src/shared/httpGuard'
import { effectiveRequest } from '../../src/shared/httpInherit'
import { optionsCount, resolvedOptions, timeoutOf } from '../../src/shared/httpOptions'

const answer = (body: string, more: Partial<HttpResponse> = {}): HttpResponse => ({ status: 200, statusText: 'OK', headers: [], body, time: 1, size: body.length, url: 'u', ...more })
const out = (more: Partial<HttpRunResult>): HttpRunResult => ({ logs: [], vars: {}, chain: [], hasResult: false, ...more })

describe('how a request is sent', () => {
  it('the nearest one that sets an option wins; «no» is a value, not an absence', () => {
    expect(resolvedOptions([{ options: { verify: false, timeoutSec: 5 } }, {}, { options: { verify: true, redirects: false } }])).toEqual({ verify: true, timeoutSec: 5, redirects: false })
    const f = { ...newFolder('F'), options: { cookies: true } }
    expect(effectiveRequest(newRequest(), [f]).options).toEqual({ cookies: true })
    expect(optionsCount({ verify: false, timeoutSec: undefined })).toBe(1)
  })
  it('seconds: within the limits, nonsense — not set', () => {
    expect([timeoutOf('7'), timeoutOf(9999), timeoutOf(''), timeoutOf(-1), timeoutOf(null)]).toEqual([7, 600, undefined, undefined, undefined])
  })
})

describe('a folder’s run', () => {
  it('CSV: the separator by the first line, quoted cells, a BOM; JSON: a list of objects', () => {
    expect(parseRows('\uFEFFid;name\r\n1;"а; ""б"" в"\r\n\r\n2;"две\nстроки"\r\n').rows).toEqual([
      { id: '1', name: 'а; "б" в' },
      { id: '2', name: 'две\nстроки' },
    ])
    expect(parseRows('[{"id":1,"o":{"a":2},"n":null}]').rows).toEqual([{ id: '1', o: '{"a":2}', n: '' }])
    expect(parseRows('a,b\n1').rows).toEqual([{ a: '1', b: '' }])
    for (const bad of ['id', '[1]', '[{', '[]', 'a,,b\n1,2,3']) expect(() => parseRows(bad), bad).toThrow()
  })
  it('the plan: the table only when it is on; the retries within the limits', () => {
    expect(chainPlan({ run: { data: 'a\n1', dataOn: false, retries: 999, retryWait: 1 } }, ['x'])).toEqual({ ids: ['x'], stopOn: 'error, 4xx, 5xx', retry: { times: 20, waitSec: 1, on: 'error, 429, 5xx' } })
    expect(chainPlan({ stopOn: '', run: { data: 'a\n1', dataOn: true } }, ['x'])).toEqual({ ids: ['x'], stopOn: '', rows: [{ a: '1' }], rowsGoOn: false })
  })
  it('only the failed: rows whole of a table, requests without one; a check that did not hold is a failure', () => {
    const bad = out({ response: answer(''), checks: [{ label: 'c', ok: false, got: 'x' }] })
    const steps = [stepMark({ row: 0, index: 0, id: 'a', tries: 1, out: out({ response: answer('') }) }), stepMark({ row: 2, index: 1, id: 'b', tries: 1, out: bad })]
    expect(steps[1]).toMatchObject({ checks: '0/1' })
    expect(failedPlan({ ids: ['a', 'b'], stopOn: '' }, steps)?.ids).toEqual(['b'])
    expect(failedPlan({ ids: ['a', 'b'], stopOn: '', rows: [{}, {}, {}] }, steps)?.onlyRows).toEqual([2])
    expect(failedPlan({ ids: ['a'], stopOn: '' }, steps.slice(0, 1))).toBeUndefined()
  })
})

describe('a protected environment', () => {
  const doc = (on: boolean): HttpDoc => ({ ...emptyHttpDoc(), envs: [{ id: 'e', name: 'Бой', vars: [], ...(on ? { protected: true } : {}) }], env: 'e' })
  it('asks for changing methods only — also of the requests run before', () => {
    const post = { ...newRequest('П'), method: 'POST' as const }
    const get = { ...newRequest('Г'), pre: { requests: [post.id], script: '' } }
    const d = { ...doc(true), items: [post, get] }
    expect(guardQuestion(d, [newRequest()])).toBeUndefined()
    expect(guardQuestion(d, [post])).toMatch(/«Бой» защищено.*POST «П»/)
    expect(guardQuestion(d, [get])).toMatch(/POST «П»/)
    expect(guardQuestion({ ...d, envs: doc(false).envs }, [post])).toBeUndefined()
  })
  it('may change: a changing method, a script that sends — its own or a folder’s', () => {
    const get = newRequest('Г')
    const f = { ...newFolder('F'), pre: "await qa.send({ url: 'x', method: 'POST' })", children: [get] }
    expect(mayChange({ ...emptyHttpDoc(), items: [get] }, [get])).toBe(false)
    expect(mayChange({ ...emptyHttpDoc(), items: [f] }, [get])).toBe(true)
    expect(mayChange(emptyHttpDoc(), [{ ...get, post: 'pm.sendRequest("x")' }])).toBe(true)
  })
})

describe('examples and comparing', () => {
  it('an example holds no login headers; too big, not a text, too many — refused', () => {
    const e = exampleOf(answer('{}', { headers: [['Set-Cookie', 's'], ['X', '1']] }), '')
    expect(e).toMatchObject({ name: '200 OK', headers: [['X', '1']] })
    expect(() => exampleOf(answer('', { binary: true }), 'x')).toThrow(/не текст/)
    expect(() => exampleOf(answer('x'.repeat(EXAMPLE_LIMITS.bodyChars + 1)), 'x')).toThrow(/велик/)
    const r = { examples: Array.from({ length: EXAMPLE_LIMITS.perRequest }, () => e) }
    expect(() => addExample(r, e)).toThrow(/удалите/)
  })
  it('JSON by its meaning: the order of keys and the layout are no change', () => {
    expect(diffText(compareAnswers(answer('{"a":1,"b":2}'), answer('{ "b": 2, "a": 1 }')))).toBe('Тело одинаковое')
    const d = diffText(compareAnswers(answer('{"a":1}'), answer('{"a":2}', { status: 201 })))
    expect(d).toContain('Статус: 200 → 201')
    expect(d).toMatch(/- .*"a": 1[\s\S]*\+ .*"a": 2/)
  })
})

describe('a request as code', () => {
  const r = { ...newRequest('R'), method: 'POST' as const, url: 'https://a.test/x', params: [kv('q', 'а б')], auth: { ...newAuth('bearer'), token: "t'1" }, body: { mode: 'json' as const, text: '{"n":"{{n}}"}', rawType: '', rows: [] } }
  const code = (lang: keyof typeof HTTP_CODE) => HTTP_CODE[lang].make(r, { n: 'O\'N "x"' }, DEFAULT_HTTP_SETTINGS)
  it('JavaScript: it runs and sends what the app does', async () => {
    let sent: { url: string; init: { method: string; headers: Record<string, string>; body: string } } | undefined
    const fetch = async (url: string, init: never) => ((sent = { url: String(url), init }), new Response('{}', { headers: { 'content-type': 'application/json' } }))
    const AsyncFunction = (async () => undefined).constructor as new (...a: string[]) => (...a: unknown[]) => Promise<unknown>
    await new AsyncFunction('fetch', 'console', code('js'))(fetch, { log: () => undefined })
    expect(sent!.url).toBe('https://a.test/x?q=%D0%B0%20%D0%B1')
    expect(sent!.init.method).toBe('POST')
    expect(new Headers(sent!.init.headers).get('authorization')).toBe("Bearer t'1")
    expect(JSON.parse(sent!.init.body)).toEqual({ n: 'O\'N "x"' })
  })
  it('Python: requests, with everything of it', () => {
    const py = code('python')
    expect(py).toContain('import requests')
    expect(py).toContain('https://a.test/x')
    expect(py).toMatch(/Bearer t/)
  })
})
