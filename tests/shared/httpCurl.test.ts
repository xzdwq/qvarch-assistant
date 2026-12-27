import { describe, expect, it } from 'vitest'
import { kv } from '../../src/shared/http'
import { isCurl, parseCurl, shellWords } from '../../src/shared/httpCurl'

describe('a cURL command into a request', () => {
  it('known by its first word', () => {
    expect(isCurl("curl 'https://h.test'")).toBe(true)
    expect(isCurl('  $ curl.exe -X GET h.test')).toBe(true)
    expect(isCurl('https://h.test/curl ')).toBe(false)
    expect(isCurl('curly brackets')).toBe(false)
  })
  it('DevTools, bash: the address, its params, headers, a JSON body, the token', () => {
    const { request: r, notes } = parseCurl(`curl 'https://h.test/api/items?q=a%20b&on' \\
  -H 'accept: */*' \\
  -H 'authorization: Bearer abc.def' \\
  -H 'content-type: application/json' \\
  --data-raw $'{"a":"it\\'s\\u0021"}' --compressed`)
    expect([r.method, r.url, r.name]).toEqual(['POST', 'https://h.test/api/items', '/api/items'])
    expect(r.params).toEqual([kv('q', 'a b'), kv('on', '')])
    expect(r.headers).toEqual([kv('accept', '*/*')])
    expect(r.auth).toMatchObject({ type: 'bearer', token: 'abc.def' })
    expect(r.body).toMatchObject({ mode: 'json', text: `{"a":"it's!"}` })
    expect(notes).toEqual([])
  })
  it('DevTools, cmd: carets and escaped quotes', () => {
    const { request: r } = parseCurl('curl ^"https://h.test/x?a=1^&b=2^" ^\r\n  -H ^"content-type: application/json^" ^\r\n  --data-raw ^"^{^\\^"a^\\^":1^}^"')
    expect(r.params).toEqual([kv('a', '1'), kv('b', '2')])
    expect(r.body).toMatchObject({ mode: 'json', text: '{"a":1}' })
  })
  it('PowerShell lines; an address with & and no quotes; what follows a pipe is not taken', () => {
    expect(parseCurl('curl.exe -X PUT `\n h.test/x?a=1&b=2 | jq .').request).toMatchObject({ method: 'PUT', url: 'http://h.test/x', params: [kv('a', '1'), kv('b', '2')] })
    expect(shellWords("a 'b c'\"d\"\\ e '' ; f")).toEqual(['a', 'b cd e', ''])
  })
  it('data: a form by default, -G into the address, several joined, glued flags', () => {
    expect(parseCurl('curl -d a=1 -d b=2%203 h.test').request).toMatchObject({ method: 'POST', body: { mode: 'urlencoded', rows: [kv('a', '1'), kv('b', '2 3')] } })
    expect(parseCurl('curl -sSG --data-urlencode "q=a b&c" h.test').request).toMatchObject({ method: 'GET', params: [kv('q', 'a b&c')], body: { mode: 'none' } })
    expect(parseCurl('curl -XDELETE -uuser:p:w h.test').request).toMatchObject({ method: 'DELETE', auth: { type: 'basic', user: 'user', pass: 'p:w' } })
    expect(parseCurl(`curl -d '{"a":1}' h.test`).request.body).toMatchObject({ mode: 'raw', rawType: 'application/x-www-form-urlencoded' })
    expect(parseCurl(`curl --json '{"a":1}' h.test`).request.body).toMatchObject({ mode: 'json' })
  })
  it('files, unknown flags, a second address — told', () => {
    const { request: r, notes } = parseCurl('curl -F a=1 -F f=@x.png --weird 5 -k https://h.test https://other.test')
    expect(r.url).toBe('https://h.test')
    expect(r.body.mode).toBe('form')
    expect(r.body.rows.map((x) => x.on)).toEqual([true, false])
    expect(notes.join('\n')).toMatch(/x\.png[\s\S]*--weird[\s\S]*-k[\s\S]*первый адрес/)
  })
  it('not a command, no address', () => {
    expect(() => parseCurl('wget x')).toThrow(/не команда/)
    expect(() => parseCurl('curl -s')).toThrow(/нет адреса/)
  })
})
