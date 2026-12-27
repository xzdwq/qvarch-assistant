import { describe, expect, it } from 'vitest'
import { newFolder, newRequest, stopReason, type HttpResponse, type HttpRunResult } from '../../src/shared/http'
import { answerFileName, historyExtra, looksBinary, mimeOfFile } from '../../src/shared/httpAnswer'
import { HTTP_CHECK_WHAT, HTTP_CHECK_WHATS, jsonAt, newCheck, runChecks, setCheckWhat, statusIn, type HttpCheck } from '../../src/shared/httpChecks'
import { searchRows } from '../../src/shared/httpCollection'

const answer = (o: Partial<HttpResponse> = {}): HttpResponse => ({ status: 200, statusText: 'OK', headers: [['Content-Type', 'application/json']], body: '{"items":[{"id":7,"name":"Ann"}],"total":1,"none":null,"a.b":2}', time: 120, size: 10, url: 'https://h.test/x', ...o })
const check = (o: Partial<HttpCheck>): HttpCheck => ({ on: true, what: 'json', path: '', op: 'eq', value: '', ...o })
const ok = (c: Partial<HttpCheck>, r = answer(), vars = {}) => runChecks([check(c)], r, vars)[0].ok

describe('checks of an answer without code', () => {
  it('the status: codes, classes, ranges', () => {
    expect(statusIn('200, 404', 404)).toBe(true)
    expect(statusIn('2xx', 204)).toBe(true)
    expect(statusIn('200-204', 205)).toBe(false)
    expect(statusIn('', 200)).toBe(false)
    expect(ok({ what: 'status', op: 'isNot', value: '5xx' })).toBe(true)
  })
  it('a JSON field by its path: a number by its value, null is there, a missing one is not', () => {
    expect(jsonAt({ a: [{ 'b.c': 1 }] }, '$.a[0]["b.c"]')).toBe(1)
    expect(jsonAt({ a: 1 }, 'constructor')).toBeUndefined()
    expect(ok({ path: 'items[0].id', value: '7' })).toBe(true)
    expect(ok({ path: 'items.length', op: 'gt', value: '0' })).toBe(true)
    expect(ok({ path: 'none', op: 'exists' })).toBe(true)
    expect(ok({ path: 'gone', op: 'exists' })).toBe(false)
    expect(ok({ path: 'gone', op: 'absent' })).toBe(true)
    expect(ok({ path: 'gone', op: 'eq', value: '' })).toBe(false)
    expect(ok({ path: 'items[0].name', op: 'lt', value: '5' })).toBe(false)
  })
  it('a header in any case, the time, the text; variables filled', () => {
    expect(ok({ what: 'header', path: 'content-type', op: 'contains', value: 'json' })).toBe(true)
    expect(ok({ what: 'time', op: 'lt', value: '{{max}}' }, answer(), { max: '500' })).toBe(true)
    expect(ok({ what: 'body', op: 'matches', value: '"id":\\d+' })).toBe(true)
  })
  it('what cannot be checked does not hold and says why; an off one is not made', () => {
    expect(runChecks([check({ path: 'a' })], answer({ body: '<html>' }), {})[0]).toMatchObject({ ok: false, got: 'ответ — не JSON' })
    expect(runChecks([check({ what: 'body', op: 'matches', value: '(' })], answer(), {})[0].ok).toBe(false)
    expect(runChecks([check({ on: false })], answer(), {})).toEqual([])
  })
  it('another thing looked at never keeps a comparison it does not have', () => {
    for (const what of HTTP_CHECK_WHATS) {
      const c = newCheck('json')
      c.op = 'gt'
      setCheckWhat(c, what)
      expect(HTTP_CHECK_WHAT[what].ops).toContain(c.op)
    }
  })
  it('stops a chain only when asked to', () => {
    const out: HttpRunResult = { response: answer(), hasResult: false, logs: [], vars: {}, chain: [], checks: [{ label: 'Статус равен 201', ok: false }] }
    expect(stopReason('error, 4xx', out)).toBeUndefined()
    expect(stopReason('check', out)).toBe('проверка не прошла: Статус равен 201')
  })
})

describe('an answer as a file', () => {
  it('named by the server, else by the address and the type; safe for Windows', () => {
    expect(answerFileName({ url: 'https://h.test/a', headers: [['content-disposition', "attachment; filename*=UTF-8''%D0%BE%D1%82%D1%87%D1%91%D1%82.pdf"]] })).toBe('отчёт.pdf')
    expect(answerFileName({ url: 'https://h.test/a', headers: [['Content-Disposition', 'attachment; filename="..\\..\\a:b.txt"']] })).not.toMatch(/[\\/:]/)
    expect(answerFileName({ url: 'https://h.test/api/users?x=1', headers: [['content-type', 'application/json; charset=utf-8']] })).toBe('users.json')
    expect(answerFileName({ url: 'https://h.test', headers: [] })).toBe('response.txt')
  })
  it('its type, whether it is a text', () => {
    expect(mimeOfFile('C:\\x\\A.PNG')).toBe('image/png')
    expect(mimeOfFile('noext')).toBe('application/octet-stream')
    expect(looksBinary(new Uint8Array([80, 0, 1]))).toBe(true)
    expect(looksBinary(new TextEncoder().encode('текст'))).toBe(false)
  })
  it('kept runs beyond the limits: the old, then the oldest over the room', () => {
    const day = 86_400_000
    const f = (path: string, at: number, size = 10) => ({ path, at, size })
    expect(historyExtra([f('old', 0), f('a', 40 * day), f('b', 41 * day), f('c', 42 * day)], 42 * day, { days: 30, totalBytes: 20 }).map((x) => x.path)).toEqual(['a', 'old'])
  })
})

describe('the search in the tree', () => {
  const req = (name: string, url: string) => ({ ...newRequest(name), url })
  const users = { ...newFolder('Users'), open: false, children: [req('List', 'https://h.test/users'), req('One', 'https://h.test/users/1')] }
  const items = [users, req('Ping', 'https://h.test/ping')]
  const found = (q: string) => searchRows(items, q).map((r) => `${r.depth}${r.node.name}`)
  it('by the name, the address, the method, the folder — folded folders too', () => {
    expect(found('')).toEqual(['0Users', '0Ping'])
    expect(found('users/1')).toEqual(['0Users', '1One'])
    expect(found('users list')).toEqual(['0Users', '1List'])
    expect(found('get ping')).toEqual(['0Ping'])
    expect(found('nothing')).toEqual([])
  })
})
