import { describe, expect, it } from 'vitest'
import { fillBody } from '../../src/notebook/blocks/http/httpText'
import { BODY_MODES, buildHeaders, buildUrl, kv, newRequest, toCurl, type HttpBodyMode, type HttpRequest } from '../../src/shared/http'
import { jsonBodyError } from '../../src/shared/httpCollection'

const NASTY = 'он сказал "да"\\нет\nвторая\tстрока'
const vars: Record<string, string> = { t: NASTY, n: '5', list: '[1,"a"]', o: '{"a":"x\\"y"}', ref: '{{n}}', word: 'слово', slash: 'c:\\' }
const encode = (text: string, mode: HttpBodyMode = 'json', v = vars) => BODY_MODES[mode].encode({ mode, text, rawType: 'text/plain', rows: [kv('a', '{{t}}')] }, v)
const read = (text: string, v = vars) => JSON.parse(encode(text, 'json', v) as string)
const post = (patch: Partial<HttpRequest>): HttpRequest => ({ ...newRequest('r'), method: 'POST', url: 'https://api.test/x', ...patch })

describe('the HTTP section: variables in a JSON body', () => {
  it('inside a string — escaped: whole, a part of it, several in one, a key', () => {
    expect(read('{"q":"{{t}}"}')).toEqual({ q: NASTY })
    expect(read('{"id":"id-{{n}}","two":"{{ t }} / {{slash}}{{t}}","{{t}}":1}')).toEqual({ id: 'id-5', two: `${NASTY} / c:\\${NASTY}`, [NASTY]: 1 })
    expect(encode('{"q":"{{word}}"}')).toBe('{"q":"слово"}')
  })
  it('outside quotes — as it is: a number, a list, an object, the whole body', () => {
    expect(encode('{"n":{{n}},"l":{{list}},"o":{{o}}}')).toBe('{"n":5,"l":[1,"a"],"o":{"a":"x\\"y"}}')
    expect(encode('{{o}}')).toBe('{"a":"x\\"y"}')
    expect(() => encode('{"q":{{t}}}')).toThrow(/^Тело — не JSON/)
  })
  it('the escapes of the string itself do not confuse what is inside', () => {
    expect(read('{"a":"\\"{{t}}\\"","n":{{n}},"b":"c:\\\\","c":"{{t}}"}')).toEqual({ a: `"${NASTY}"`, n: 5, b: 'c:\\', c: NASTY })
  })
  it('a value naming another variable is a text: not filled again', () => {
    expect(read('{"a":"{{ref}}"}')).toEqual({ a: '{{n}}' })
  })
  it('a name without a value stays (an object’s own method is not one)', () => {
    expect(encode('{"a":"{{none}} {{constructor}}","b":"{{t}}"}')).toBe(`{"a":"{{none}} {{constructor}}","b":${JSON.stringify(NASTY)}}`)
  })
  it('a GraphQL request — a JSON as any: its query a string, the variables beside it', () => {
    const body = '{"query":"query Q($q: String) { items(q: $q, n: {{n}}) { id owner {name}} }","variables":{"q":"{{t}}","n":{{n}}}}'
    expect(read(body)).toEqual({ query: 'query Q($q: String) { items(q: $q, n: 5) { id owner {name}} }', variables: { q: NASTY, n: 5 } })
  })
  it('the copied cURL carries the same body as is sent', () => {
    const text = '{"q":"{{word}} \\"{{t}}","n":{{n}}}'
    const r = post({ body: { mode: 'json', text, rawType: '', rows: [] } })
    expect(BODY_MODES.json.curl(r.body, vars)).toEqual([['--data-raw', encode(text)]])
    expect(toCurl(r, vars)).toContain(`--data-raw '${encode(text) as string}'`)
  })
  it('the address, headers, the login, a text, forms — as they were', () => {
    const v = { t: 'a"b\\c' }
    const r = post({ url: 'https://api.test/{{t}}', params: [kv('q', '"{{t}}"')], headers: [kv('X', '"{{t}}"')], auth: { type: 'bearer', token: '{{t}}', user: '', pass: '' } })
    expect(buildUrl(r, v)).toBe(`https://api.test/a"b\\c?q=${encodeURIComponent('"a"b\\c"')}`)
    expect(buildHeaders(r, v)).toEqual([['X', '"a"b\\c"'], ['Authorization', 'Bearer a"b\\c']])
    expect(encode('{"q":"{{t}}"}', 'raw', v)).toBe('{"q":"a"b\\c"}')
    expect(new URLSearchParams(encode('', 'urlencoded', v) as string).get('a')).toBe('a"b\\c')
    expect((encode('', 'form', v) as FormData).get('a')).toBe('a"b\\c')
  })
  it('the check beside the editor: a variable anywhere in a string or outside it is right, a broken body is not', () => {
    for (const ok of ['{"a":"id-{{n}}"}', '{"a":"{{n}} - {{t}}!"}', '{"a":"{{t}}","b":{{n}}}', '{{o}}', '[{{none}}]']) expect([ok, jsonBodyError(ok)]).toEqual([ok, ''])
    for (const bad of ['{"a":"{{n}}}', '{"a":{{n}}"}', '{"a" {{n}}}']) expect([bad, jsonBodyError(bad) !== '']).toEqual([bad, true])
  })
})

describe("a note's block whose names the HTTP section fills", () => {
  /** The note's values first, then the section's variables — as the run does. */
  const sent = (text: string, note: Record<string, unknown>, v = vars) => {
    const filled = fillBody(text, 'application/json', note)
    expect(filled.json).toBe(true)
    return encode(filled.text, 'json', v) as string
  }
  it('both are escaped, each once; a name neither has stays', () => {
    const body = sent('{"a":"{{mine}}","b":"{{t}}","both":"{{mine}}{{t}}","n":{{n}},"no":"{{none}}"}', { mine: NASTY })
    expect(JSON.parse(body)).toEqual({ a: NASTY, b: NASTY, both: NASTY + NASTY, n: 5, no: '{{none}}' })
  })
  it('what a note value holds — quotes, a trailing backslash, loose braces — does not shift the strings', () => {
    const body = sent('{"a":"{{mine}}","b":"{{t}}","c":"x }}","d":{{n}},"e":"{{t}}"}', { mine: 'q" {{ z\\' })
    expect(JSON.parse(body)).toEqual({ a: 'q" {{ z\\', b: NASTY, c: 'x }}', d: 5, e: NASTY })
  })
  it('a note value outside quotes (an object with a text of its own) goes whole', () => {
    expect(JSON.parse(sent('{"o":{{obj}},"b":"{{t}}"}', { obj: { s: NASTY } }))).toEqual({ o: { s: NASTY }, b: NASTY })
  })
})
