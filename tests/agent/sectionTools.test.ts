import { describe, expect, it } from 'vitest'
import { emptyHttpDoc, newRequest, type HttpDoc } from '../../src/shared/http'
import { httpRequestOf } from '../../src/renderer/src/app/http/agentArgs'
import { httpOutline, httpRequestText, httpRunText, removeHttpNode, upsertHttpRequest } from '../../src/renderer/src/app/http/agentRequest'
import { termTail } from '../../src/shared/shell/termText'

const doc = (): HttpDoc => ({ ...emptyHttpDoc(), items: [], vars: [{ on: true, key: 'token', value: 's', secret: true }] })

describe('HTTP for an agent', () => {
  it('a request made in a folder path (made when missing), its fields set', () => {
    const d = doc()
    const r = upsertHttpRequest(d, { folder: 'Api/Users', name: 'List', method: 'post', url: '{{base}}/users', headers: { Accept: 'json' }, body: { a: 1 } })
    expect(r.method).toBe('POST')
    expect(r.body.mode).toBe('json')
    expect(r.body.text).toContain('"a": 1')
    expect(httpOutline(d)).toContain('📁 Api')
    expect(httpOutline(d)).toContain(`- POST List — {{base}}/users (${r.id})`)
    expect(httpOutline(d)).toContain('token (секрет)')
    expect(httpOutline(d)).not.toContain(': s')
    const env = { id: 'e1', name: 'Test', vars: [{ on: true, key: 'base', value: 'http://secret.host' }] }
    expect(httpOutline({ ...d, envs: [env], env: 'e1' })).toContain('→ Test (base)')
    expect(httpOutline({ ...d, envs: [env], env: 'e1' })).not.toContain('secret.host')
  })
  it('a request changed by its id: only the fields given', () => {
    const d = doc()
    const r = upsertHttpRequest(d, { name: 'A', url: 'http://x' })
    upsertHttpRequest(d, { id: r.id, method: 'DELETE' })
    expect(r.url).toBe('http://x')
    expect(r.method).toBe('DELETE')
    expect(d.items).toHaveLength(1)
  })
  it('bad values and unknown requests are said', () => {
    const d = doc()
    expect(() => upsertHttpRequest(d, { method: 'FETCH' })).toThrow(/Метод/)
    expect(() => upsertHttpRequest(d, { auth: { type: 'oauth2', oauth: { flow: 'nope' as never } } })).toThrow(/Способ входа/)
    const o = upsertHttpRequest(d, { name: 'O', auth: { type: 'oauth2', oauth: { realm: 'r', flow: 'client' } } })
    expect(o.auth.oauth).toMatchObject({ server: 'keycloak', realm: 'r', flow: 'client' })
    upsertHttpRequest(d, { id: o.id, auth: { oauth: { clientId: 'c' } } })
    expect(o.auth.oauth).toMatchObject({ realm: 'r', clientId: 'c', flow: 'client' })
    expect(() => upsertHttpRequest(d, { id: 'nope' })).toThrow(/Нет запроса/)
    d.items.push({ ...newRequest('Same') }, { ...newRequest('Same') })
    expect(() => httpRequestOf(d, 'Same')).toThrow(/несколько/)
  })
  it('a request (by name) and a folder (by id, with all in it) deleted; an unknown one said', () => {
    const d = doc()
    const a = upsertHttpRequest(d, { folder: 'Api', name: 'A' })
    upsertHttpRequest(d, { name: 'Top' })
    expect(removeHttpNode(d, 'A')).toContain('«A»')
    expect(httpOutline(d)).not.toContain(a.id)
    const folder = d.items.find((n) => n.type === 'folder')!
    upsertHttpRequest(d, { folder: 'Api', name: 'B' })
    expect(removeHttpNode(d, folder.id)).toContain('папка')
    expect(d.items.map((n) => n.name)).toEqual(['Top'])
    expect(() => removeHttpNode(d, 'nope')).toThrow(/Нет запроса/)
  })
  it('a request and a run read as text; a long body cut', () => {
    const r = newRequest('X')
    expect(httpRequestText(r)).toContain('GET')
    const out = httpRunText({ response: { status: 200, statusText: 'OK', headers: [['a', 'b']], body: 'x'.repeat(5000), time: 5, size: 5000, url: 'u' }, hasResult: false, logs: [], vars: {}, chain: [] })
    expect(out).toContain('200 OK')
    expect(out).toContain('обрезано')
  })
})

describe('a terminal’s output for an agent', () => {
  it('plain text: no colours, a redrawn line — its last state, the last lines', () => {
    expect(termTail('\x1b[32mok\x1b[0m\r\nprogress 10%\rprogress 100%\r\nend', 10)).toBe('ok\nprogress 100%\nend')
    expect(termTail('a\nb\nc', 2)).toBe('…(ещё 1 строк выше)\nb\nc')
  })
})
