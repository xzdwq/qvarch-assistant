import { describe, expect, it } from 'vitest'
import { formatNetwork, NETWORK_PRESETS, networkConditions, networkGuide, networkLabel, parseNetwork, presetFor } from '../../src/shared/browser/networkThrottle'
import { browserBody, parseBrowserBody } from '../../src/shared/noteBrowser'

describe('network throttling', () => {
  it('reads a preset, own numbers, and nothing', () => {
    expect(parseNetwork('slow3g')).toEqual({ latency: 2000, downKbps: 400, upKbps: 400, offline: false })
    expect(parseNetwork('Offline')?.offline).toBe(true)
    expect(parseNetwork('300ms 1000kbps 500kbps')).toEqual({ latency: 300, downKbps: 1000, upKbps: 500, offline: false })
    expect(parseNetwork('300ms 1000kbps')).toEqual({ latency: 300, downKbps: 1000, upKbps: 1000, offline: false })
    for (const t of ['', 'off', 'fast', '300 1000', undefined]) expect(parseNetwork(t)).toBeUndefined()
  })
  it('writes back what it read', () => {
    for (const p of NETWORK_PRESETS) expect(formatNetwork(parseNetwork(p.id)!)).toBe(p.id)
    expect(formatNetwork(parseNetwork('300ms 1000kbps 500kbps')!)).toBe('300ms 1000kbps 500kbps')
    expect(presetFor(parseNetwork('300ms 1000kbps')!)).toBeUndefined()
  })
  it('the protocol gets bytes per second; none — the limits off', () => {
    expect(networkConditions(parseNetwork('300ms 1000kbps 0kbps'))).toEqual({ offline: false, latency: 300, downloadThroughput: 125000, uploadThroughput: -1 })
    expect(networkConditions(undefined)).toEqual({ offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    expect(networkConditions(parseNetwork('offline')).offline).toBe(true)
  })
  it('labels and the guide name every preset', () => {
    expect(networkLabel(undefined)).toBe('Без ограничений')
    expect(networkLabel(parseNetwork('slow3g'))).toBe('Медленный 3G')
    expect(networkLabel(parseNetwork('100ms 50kbps'))).toBe('100 мс · ↓50 · ↑50 кбит/с')
    for (const p of NETWORK_PRESETS) expect(networkGuide()).toContain(p.id)
  })
  it('kept in the browser block body', () => {
    const b = parseBrowserBody('url: https://a.test\nheight: 400\nnetwork: slow4g')
    expect(b.network).toEqual(parseNetwork('slow4g'))
    expect(browserBody(b)).toBe('url: https://a.test\nheight: 400\nnetwork: slow4g')
    const plain = parseBrowserBody('url: https://a.test\nheight: 400')
    expect(plain.network).toBeUndefined()
    expect(browserBody(plain)).toBe('url: https://a.test\nheight: 400')
  })
})
