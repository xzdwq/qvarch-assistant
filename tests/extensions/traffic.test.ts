import { describe, expect, it } from 'vitest'
import { filterCheck, passTraffic, trafficDecision, trafficFilter, urlPatternMatch, type TrafficInfo, type TrafficStep } from '../../src/shared/extensions/traffic'

const req: TrafficInfo = { id: 1, url: 'https://api.example.com/v1/items?x=1', method: 'GET', type: 'xhr' }
const step = (fn: (i: TrafficInfo) => unknown, strict = false): TrafficStep => ({ strict, call: async (i) => fn(i) })

describe('extensions: the traffic', () => {
  it('address patterns: any, a host, a glob (a host glob takes the bare host too)', () => {
    expect(urlPatternMatch('*', req.url)).toBe(true)
    expect(urlPatternMatch('api.example.com', req.url)).toBe(true)
    expect(urlPatternMatch('*.example.com', req.url)).toBe(true)
    expect(urlPatternMatch('*://*.example.com/v1/*', req.url)).toBe(true)
    expect(urlPatternMatch('*://*.example.com/*', 'https://example.com/')).toBe(true)
    expect(urlPatternMatch('*://*.example.com/*', 'https://badexample.com/')).toBe(false)
    expect(urlPatternMatch('https://api.example.com/v2/*', req.url)).toBe(false)
  })
  it('a filter: one value or a list each; empty — any; types and methods ignore the case', () => {
    expect(trafficFilter({ urls: 'a.com', methods: ['post'] })).toEqual({ urls: ['a.com'], types: [], methods: ['POST'] })
    expect(filterCheck(trafficFilter(undefined))(req)).toBe(true)
    expect(filterCheck(trafficFilter({ types: ['XHR'], methods: 'get' }))(req)).toBe(true)
    expect(filterCheck(trafficFilter({ types: 'image' }))(req)).toBe(false)
    expect(filterCheck(trafficFilter({ urls: ['other.com', '*.example.com'] }))(req)).toBe(true)
  })
  it('a decision takes only what fits its stage', () => {
    expect(trafficDecision('request', { redirect: 'https://b.com/' })).toEqual({ redirect: 'https://b.com/' })
    expect(trafficDecision('request', { redirect: 'javascript:alert(1)' })).toEqual({})
    expect(trafficDecision('request', { requestHeaders: { a: '1' } })).toEqual({})
    expect(trafficDecision('requestHeaders', { requestHeaders: { a: 1 } })).toEqual({ requestHeaders: { a: '1' } })
    expect(trafficDecision('responseHeaders', { responseHeaders: { a: 'x' }, statusLine: 'HTTP/1.1 403 Forbidden' })).toEqual({ responseHeaders: { a: ['x'] }, statusLine: 'HTTP/1.1 403 Forbidden' })
    expect(trafficDecision('responseHeaders', { statusLine: 'bad' })).toEqual({})
    expect(trafficDecision('requestHeaders', { cancel: 1 })).toEqual({ cancel: true })
    expect(trafficDecision('request', 'nonsense')).toEqual({})
  })
  it('the handlers in turn: each sees what the one before left; a stop ends it', async () => {
    const seen: string[] = []
    const d = await passTraffic('requestHeaders', { ...req, requestHeaders: { a: '1' } }, [
      step((i) => ({ requestHeaders: { ...i.requestHeaders, b: '2' } })),
      step((i) => (seen.push(Object.keys(i.requestHeaders ?? {}).join()), undefined)),
    ])
    expect(d).toEqual({ requestHeaders: { a: '1', b: '2' } })
    expect(seen).toEqual(['a,b'])
    let after = false
    const stop = await passTraffic('request', req, [step(() => ({ cancel: true })), step(() => (after = true))])
    expect(stop).toEqual({ cancel: true })
    expect(after).toBe(false)
  })
  it("a failing handler is passed over — a strict extension's stops the request", async () => {
    const boom = () => {
      throw new Error('нет ответа')
    }
    expect(await passTraffic('request', req, [step(boom), step(() => ({ redirect: 'https://b.com/' }))])).toEqual({ redirect: 'https://b.com/' })
    expect(await passTraffic('request', req, [step(boom, true), step(() => ({ redirect: 'https://b.com/' }))])).toEqual({ cancel: true })
  })
})
