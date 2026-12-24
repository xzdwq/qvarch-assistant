import { describe, expect, it } from 'vitest'
import { DoneWatch, type DoneTaker } from '../../src/main/extensions/doneWatch'
import { BODY_MAX, requestBody } from '../../src/shared/extensions/requestBody'
import type { TrafficInfo } from '../../src/shared/extensions/traffic'

const bytes = (s: string) => ({ bytes: new TextEncoder().encode(s) })
const req = (id: number, url = 'https://app.test/api', method = 'POST') => ({ id, url, method, resourceType: 'xhr', page: 'https://app.test/board', uploadData: [bytes('{"a":1}')] })
function watch(over: Partial<DoneTaker> = {}) {
  const got: TrafficInfo[] = []
  const taker: DoneTaker = { sites: ['app.test'], takes: () => true, send: (i) => got.push(i), ...over }
  return { got, w: new DoneWatch(() => [taker], () => 't1') }
}

describe('requestBody', () => {
  it('the parts together as text; a file is not read; none — nothing', () => {
    expect(requestBody([bytes('при'), bytes('вет')])).toEqual({ body: 'привет' })
    expect(requestBody([bytes('a'), { file: 'C:/secret.txt' }])).toEqual({ body: 'a' })
    expect(requestBody(undefined)).toEqual({})
  })
  it('cut at a whole character, saying so', () => {
    expect(requestBody([bytes('яяя')], 5)).toEqual({ body: 'яя', bodyCut: true })
    expect(requestBody([bytes('x'.repeat(BODY_MAX + 1))]).body).toHaveLength(256 * 1024)
  })
})
describe('DoneWatch', () => {
  it('told once a request is done, with its status and body', () => {
    const { got, w } = watch()
    w.started(req(1))
    expect(got).toEqual([])
    w.completed({ id: 1, statusCode: 403 })
    w.completed({ id: 1, statusCode: 200 })
    expect(got).toEqual([{ id: 1, url: 'https://app.test/api', method: 'POST', type: 'xhr', tabId: 't1', status: 403, page: 'https://app.test/board', body: '{"a":1}' }])
  })
  it('only of the extension’s own sites, whatever its filter', () => {
    const { got, w } = watch()
    w.started(req(1, 'https://bank.test/login'))
    w.completed({ id: 1, statusCode: 200 })
    expect(got).toEqual([])
    expect(w.size).toBe(0)
  })
  it('a form saved, answered by a redirect: told with its own body; what is sent again as it was — told at its end', () => {
    const { got, w } = watch({ takes: (r) => r.method === 'POST' })
    w.started(req(1))
    w.redirected({ id: 1, statusCode: 302 })
    w.started({ ...req(1, 'https://app.test/done', 'GET'), uploadData: undefined })
    w.completed({ id: 1, statusCode: 200 })
    expect(got.map((i) => [i.method, i.status, i.body])).toEqual([['POST', 302, '{"a":1}']])
    w.started(req(2))
    w.redirected({ id: 2, statusCode: 307 })
    w.started(req(2))
    w.completed({ id: 2, statusCode: 201 })
    expect(got).toHaveLength(2)
    expect(got[1].status).toBe(201)
  })
  it('another site’s page asking this one — not told; a worker’s (no page known) — told without a page', () => {
    const { got, w } = watch()
    w.started({ ...req(1), page: 'https://evil.test/' })
    w.completed({ id: 1, statusCode: 200 })
    expect(got).toEqual([])
    w.started({ ...req(2), page: undefined })
    w.completed({ id: 2, statusCode: 200 })
    expect(got).toHaveLength(1)
    expect(got[0]).not.toHaveProperty('page')
  })
  it('not taken by the filter, broken off — nothing, nothing kept', () => {
    const a = watch({ takes: () => false })
    a.w.started(req(1))
    expect(a.w.size).toBe(0)
    const b = watch()
    b.w.started(req(2))
    b.w.failed(2)
    b.w.completed({ id: 2, statusCode: 200 })
    expect(b.got).toEqual([])
  })
})
