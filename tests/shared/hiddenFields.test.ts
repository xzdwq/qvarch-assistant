import { describe, expect, it } from 'vitest'
import { fieldPaths, HIDDEN_FOR_MODEL as H, hiddenLeaves, hideMd, isHiddenPath, maskNoteText, maskValue, parseHide, patternsUnder, restoreHidden, SecretMask } from '../../src/shared/notebook/hiddenFields'
import { infoMd, parseInfo } from '../../src/notebook/domain/blockInfo'
import { maskRun } from '../../src/notebook/engine/hiddenValues'
import type { BlockRun } from '../../src/notebook/engine/runTypes'

describe('hide: its patterns', () => {
  it('read from the info line and written back', () => {
    expect(parseHide('password, body.token,*.email')).toEqual(['password', 'body.token', '*.email'])
    expect(parseHide('')).toEqual([])
    expect(parseHide('a,*')).toEqual([])
    expect(parseHide('a..b,ok')).toEqual(['ok'])
    expect(hideMd([])).toBe('hide')
    expect(hideMd(['a', 'b.c'])).toBe('hide=a,b.c')
    expect(parseInfo('json name=keys hide').hide).toEqual([])
    expect(parseInfo('http name=t hide=body.access_token').hide).toEqual(['body.access_token'])
    expect(parseInfo('http name=t').hide).toBeUndefined()
    expect(infoMd(parseInfo('sql db=main name=rows hide=email'))).toBe('sql db=main name=rows hide=email')
    expect(infoMd(parseInfo('json hide name=k'))).toBe('json name=k hide')
  })
  it('a word — that field anywhere; dots — from the root; * — any field; indices left out; case ignored', () => {
    expect(isHiddenPath(['a', 'b'], [])).toBe(true)
    expect(isHiddenPath(['user', 'Password'], ['password'])).toBe(true)
    expect(isHiddenPath(['body', 'access_token'], ['body.access_token'])).toBe(true)
    expect(isHiddenPath(['x', 'body', 'access_token'], ['body.access_token'])).toBe(false)
    expect(isHiddenPath(['rows', 'email'], ['*.email'])).toBe(true)
    // (under a hidden field — hidden)
    expect(isHiddenPath(['creds', 'inner', 'x'], ['creds'])).toBe(true)
    expect(isHiddenPath(['name'], ['password'])).toBe(false)
    expect(patternsUnder(['body.token', 'secret', 'headers.x'], 'body')).toEqual(['token', 'secret'])
    expect(patternsUnder(['body'], 'body')).toBe('all')
  })
})

describe('hide: the fields offered when picking', () => {
  it('names alone first, then paths from the root; indices left out; a JSON text inside — its fields', () => {
    expect(fieldPaths({ status: 200, body: '{"access_token":"t","user":{"email":"e"}}', rows: [{ id: 1 }, { id: 2, 'a b': 3 }] })).toEqual(['status', 'body', 'access_token', 'user', 'email', 'rows', 'id', 'body.access_token', 'body.user', 'body.user.email', 'rows.id'])
    expect(fieldPaths('text')).toEqual([])
  })
})

describe('hide: masking a value', () => {
  const v = { status: 200, body: { access_token: 'T0KEN-123', user: { name: 'n', password: 'p4ssw0rd' } }, list: [{ email: 'a@x.test', id: 1 }] }
  it('the keys kept, the hidden values masked', () => {
    expect(maskValue(v, ['access_token', 'password', 'email'])).toEqual({ status: 200, body: { access_token: H, user: { name: 'n', password: H } }, list: [{ email: H, id: 1 }] })
    expect(maskValue(v, [])).toEqual({ status: H, body: { access_token: H, user: { name: H, password: H } }, list: [{ email: H, id: H }] })
    expect(maskValue(null, [])).toBeNull()
  })
  it('a JSON text inside (an answer’s body) masked within, its form kept', () => {
    expect(maskValue('{"token":"abc","n":1}', ['token'])).toBe(`{"token":"${H}","n":1}`)
    expect(maskValue('plain text', [])).toBe(H)
    expect(maskValue('plain text', ['token'])).toBe('plain text')
  })
  it('the hidden texts: their values, the lines of a hidden text', () => {
    expect(hiddenLeaves(v, ['access_token', 'email'])).toEqual(['T0KEN-123', 'T0KEN-123', 'a@x.test', 'a@x.test'])
    expect(hiddenLeaves({ stdout: 'line one\nkey=SECRET' }, [])).toContain('key=SECRET')
    expect(hiddenLeaves({ body: '{"token":"abc12"}' }, ['token'])).toContain('abc12')
  })
})

describe('hide: the hidden texts found anywhere', () => {
  it('masked in texts and values; short ones and plain numbers never', () => {
    const m = new SecretMask(['T0KEN-123', 'a"b\\c', 'ab', '42'])
    expect(m.text('Bearer T0KEN-123 and 42, ab')).toBe(`Bearer ${H} and 42, ab`)
    // (as JSON writes it, too)
    expect(m.text(JSON.stringify({ x: 'a"b\\c' }))).toBe(`{"x":"${H}"}`)
    expect(m.value({ h: ['Bearer T0KEN-123'] })).toEqual({ h: [`Bearer ${H}`] })
    expect(new SecretMask([]).text('x')).toBe('x')
  })
})

describe('hide: a note’s text as the AI reads it', () => {
  const note = ['# Keys', '```json name=keys hide=password', '{ "user": "u", "password": "p4ss" }', '```', '', '```yaml name=env hide', 'host: h.test', 'token: abc', '```', '```http name=t hide', 'GET https://x.test', '```'].join('\n')
  it('the data blocks’ hidden fields masked; a request’s text kept (it hides its answer)', () => {
    const m = maskNoteText(note)
    expect(m).toContain(`"password": "${H}"`)
    expect(m).toContain('"user": "u"')
    expect(m).toContain(`host: ${H}`)
    expect(m).toContain(`token: ${H}`)
    expect(m).toContain('GET https://x.test')
    expect(m).not.toContain('p4ss')
  })
  it('written back as read — the real values return; a block changed keeps the change', () => {
    const read = maskNoteText(note)
    expect(restoreHidden(note, `${read}\n\nnew line`)).toBe(`${note}\n\nnew line`)
    const changed = read.replace(`"user": "u"`, `"user": "v"`)
    expect(restoreHidden(note, changed)).toContain(`"user": "v"`)
    expect(restoreHidden('no hidden', 'x')).toBe('x')
  })
})

describe('hide: a run as the AI reads it', () => {
  it('an answer’s body and headers, the rows of a query, a value', () => {
    const r = {
      state: 'ok',
      at: 1,
      response: { status: 200, statusText: 'OK', headers: [['Set-Cookie', 'sid=1'], ['Content-Type', 'application/json']], body: '{"access_token":"T","exp":1}', time: 1, size: 1, url: 'u' },
      table: { columns: [{ name: 'id' }, { name: 'email' }], rows: [[1, 'a@x.test'], [2, null]] },
      hasValue: true,
      value: { password: 'p' },
    } as unknown as BlockRun
    const m = maskRun(r, ['body.access_token', 'headers.set-cookie', 'email', 'password'])
    expect(m.response?.body).toBe(`{"access_token":"${H}","exp":1}`)
    expect(m.response?.headers).toEqual([['Set-Cookie', H], ['Content-Type', 'application/json']])
    expect(m.table?.rows).toEqual([[1, H], [2, null]])
    expect(m.value).toEqual({ password: H })
    expect(r.value).toEqual({ password: 'p' })
  })
})
