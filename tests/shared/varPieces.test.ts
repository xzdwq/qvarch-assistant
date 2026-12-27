import { describe, expect, it } from 'vitest'
import { addressRange, parseHttpText } from '../../src/notebook/blocks/http/httpText'
import { newRequest, pickBodyMode, switchDefault, takesBrowserLogin } from '../../src/shared/http'
import { withOptions } from '../../src/shared/httpOptions'
import { pieceShown, pieceTitle, varPieces } from '../../src/shared/varPieces'

const HINTS = new Map([
  ['host', { name: 'host', value: 'https://a.test', from: 'общая' }],
  ['none', { name: 'none', value: '', from: 'общая' }],
  ['long', { name: 'long', value: `x\n${'y'.repeat(300)}`, from: 'общая' }],
])
const pieces = (text: string) => varPieces(text, (n) => HINTS.get(n))

describe('a text with its variables’ values in their places', () => {
  it('every part of it in order, none lost', () => {
    const text = '{{host}}/a/{{ id }}?q={{none}}&z'
    const got = pieces(text)
    expect(got.map((p) => p.text).join('')).toBe(text)
    expect(got.map(pieceShown)).toEqual(['https://a.test', '/a/', '{{ id }}', '?q=', 'пусто', '&z'])
    for (const p of got) expect(text.slice(p.from, p.to)).toBe(p.text)
  })
  it('a place says its variable and where it is from, or that it has no value', () => {
    expect(pieces('{{host}}{{id}}x').map(pieceTitle)).toEqual(['{{host}} · общая', '{{id}} — нет значения', undefined])
  })
  it('a long value: one line, cut', () => {
    const shown = pieceShown(pieces('{{long}}')[0])
    expect(shown.startsWith('x y')).toBe(true)
    expect(shown.length).toBeLessThan(130)
  })
  it('no variables, an unclosed one, no text', () => {
    expect(pieces('https://a')).toHaveLength(1)
    expect(pieces('a{{ho')).toEqual([{ from: 0, to: 5, text: 'a{{ho' }])
    expect(pieces('')).toEqual([])
  })
})

describe('the address in a note’s request', () => {
  const text = '# note\n\nPOST {{host}}/a\n    ?x={{x}}\n    &y=1\nX-A: {{tok}}\n\n{"a": "{{b}}"}'
  it('its line and its query’s lines, not the headers and the body', () => {
    const { from, to } = addressRange(text)
    expect(text.slice(from, to)).toBe('POST {{host}}/a\n    ?x={{x}}\n    &y=1')
  })
  it('is what the request is read from', () => {
    expect(parseHttpText(text)).toEqual({ method: 'POST', url: '{{host}}/a?x={{x}}&y=1', headers: [['X-A', '{{tok}}']], body: '{"a": "{{b}}"}' })
  })
  it('an empty text, comments only', () => {
    expect(addressRange('')).toEqual({ from: 0, to: 0 })
    expect(addressRange('# a')).toEqual({ from: 3, to: 3 })
    expect(parseHttpText('# a').url).toBe('')
  })
})

describe('the built-in browser’s sign-in', () => {
  it('by default — GraphQL only; what is set wins', () => {
    const r = newRequest()
    expect(takesBrowserLogin(r)).toBe(false)
    expect(takesBrowserLogin({ ...r, options: { cookies: true } })).toBe(true)
    pickBodyMode(r, 'graphql')
    expect(takesBrowserLogin(r)).toBe(true)
    expect(takesBrowserLogin({ ...r, options: { cookies: false } })).toBe(false)
    expect(switchDefault('verify', 'graphql')).toBe(true)
  })
  it('an option taken away leaves nothing behind', () => {
    expect(withOptions({ cookies: false }, { cookies: undefined })).toBeUndefined()
    expect(withOptions({ timeoutSec: 5 }, { cookies: false })).toEqual({ timeoutSec: 5, cookies: false })
  })
})
