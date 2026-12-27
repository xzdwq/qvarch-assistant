import { describe, expect, it } from 'vitest'
import { buildHeaders, buildUrl, emptyHttpDoc, kv, newAuth, newFolder, newRequest, type HttpDoc } from '../../src/shared/http'
import { docVarMap, matchHints, removeEnv, takeDocVars, varHints, varTyped } from '../../src/shared/httpEnv'
import { effectiveIn, foldersOf, inheritedHeaders, resolvedAuth } from '../../src/shared/httpInherit'

const doc = (): HttpDoc => ({ ...emptyHttpDoc(), vars: [kv('host', 'common'), kv('t', '0')], envs: [{ id: 'a', name: 'A', vars: [kv('host', 'a'), kv('off', '1', false), { ...kv('key', 's'), secret: true }] }, { id: 'b', name: 'B', vars: [] }], env: 'a' })

describe('environments', () => {
  it('the picked one over the common variables; its rows switched off do not count', () => {
    const d = doc()
    expect(docVarMap(d)).toEqual({ host: 'a', t: '0', key: 's' })
    expect(docVarMap(d, 'b')).toEqual({ host: 'common', t: '0' })
    expect(docVarMap({ ...d, env: 'gone' })).toEqual({ host: 'common', t: '0' })
  })
  it('what a run set goes where it is taken from — into the run’s environment, whatever is picked now', () => {
    const d = doc()
    d.env = 'b'
    expect(takeDocVars(d, 'a', { host: 'new', t: '1', fresh: 'x' })).toBe(true)
    expect(d.envs![0].vars[0].value).toBe('new')
    expect(d.vars).toEqual([kv('host', 'common'), kv('t', '1'), kv('fresh', 'x')])
  })
  it('the run’s environment deleted meanwhile: nothing written', () => {
    const d = doc()
    removeEnv(d, 'a')
    expect(d.env).toBeUndefined()
    expect(takeDocVars(d, 'a', { host: 'new' })).toBe(false)
    expect(d.vars[0].value).toBe('common')
  })
})

describe('variables offered while typing', () => {
  it('by the environment, a secret’s value hidden', () => {
    expect(varHints(doc())).toEqual([{ name: 'host', value: 'a', from: 'A' }, { name: 'key', value: '••••', from: 'A' }, { name: 't', value: '0', from: 'общая' }])
    expect(matchHints(varHints(doc()), 't').map((h) => h.name)).toEqual(['t', 'host'])
  })
  it('the place being typed, with what is there already after the caret', () => {
    expect(varTyped('x/{{ho', 6)).toEqual({ from: 2, to: 6, query: 'ho' })
    expect(varTyped('{{ho}}/y', 3)).toEqual({ from: 0, to: 6, query: 'h' })
    expect(varTyped('{{}}', 2)).toEqual({ from: 0, to: 4, query: '' })
    expect(varTyped('{{a}} b', 7)).toBeUndefined()
    expect(varTyped('{a', 2)).toBeUndefined()
  })
})

describe('what folders give their requests', () => {
  const make = () => {
    const req = { ...newRequest('r'), url: 'https://h.test/x', headers: [kv('X-Own', '1'), kv('X-Off', 'no', false)] }
    const inner = { ...newFolder('in'), headers: [kv('x-near', 'in'), kv('x-own', 'in'), kv('X-Off', 'in')], children: [req] }
    const outer = { ...newFolder('out'), headers: [kv('X-Near', 'out'), kv('X-Far', 'out')], auth: { ...newAuth('bearer'), token: 'T' }, children: [inner] }
    return { req, inner, outer, items: [newRequest('other'), outer] }
  }
  it('the folders of a node, the outermost first', () => {
    const { items, req, inner } = make()
    expect(foldersOf(items, req.id).map((f) => f.name)).toEqual(['out', 'in'])
    expect(foldersOf(items, inner.id).map((f) => f.name)).toEqual(['out'])
    expect(foldersOf(items, 'nope')).toEqual([])
  })
  it('headers: the request’s, then the nearer folder’s; a row switched off does not hide one', () => {
    const { items, req } = make()
    expect(inheritedHeaders(req.headers, foldersOf(items, req.id)).map((h) => `${h.key}=${h.value}`)).toEqual(['x-near=in', 'X-Off=in', 'X-Far=out'])
    expect(buildHeaders(effectiveIn(items, req), {})).toEqual([['X-Own', '1'], ['x-near', 'in'], ['X-Off', 'in'], ['X-Far', 'out'], ['Authorization', 'Bearer T']])
  })
  it('the authorization: the nearest set one; «none» stops it', () => {
    const { items, req, inner, outer } = make()
    const from = () => resolvedAuth(req.auth, foldersOf(items, req.id))
    expect(from().from).toBe(outer)
    Object.assign(inner, { auth: newAuth('none') })
    expect(from()).toMatchObject({ auth: { type: 'none' } })
    Object.assign(inner, { auth: newAuth('inherit') })
    expect(from().auth.token).toBe('T')
  })
  it('an API key: a header or a param of the address', () => {
    const req = { ...newRequest(), url: 'https://h.test/x', auth: { ...newAuth('apikey'), apiKey: { name: 'k', value: '{{v}}', in: 'query' as const } } }
    expect(buildUrl(req, { v: 'a b' })).toBe('https://h.test/x?k=a%20b')
    expect(buildHeaders(req, {})).toEqual([])
  })
})
