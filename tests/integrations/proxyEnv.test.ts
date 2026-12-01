import { describe, expect, it } from 'vitest'
import { envValue, proxySetup } from '../../src/shared/proxyEnv'
import { browserBody, parseBrowserBody } from '../../src/shared/noteBrowser'
import { agoShort, memoryShort } from '../../src/shared/browser/tabStats'

describe("the app's proxy from its variables", () => {
  it('none given — none (the system settings stay)', () => {
    expect(proxySetup({ NO_PROXY: 'localhost' })).toBeUndefined()
  })
  it('HTTP / HTTPS / ALL as Chromium rules, the sign-in taken out of the address', () => {
    const p = proxySetup({ HTTP_PROXY: 'http://user:p%40ss@proxy.local:3128', https_proxy: 'proxy.local:3129', ALL_PROXY: 'socks5://s.local' })!
    expect(p.rules).toBe('http=http://proxy.local:3128;https=http://proxy.local:3129;socks5://s.local:1080')
    expect(p.logins).toEqual([{ host: 'proxy.local', port: 3128, user: 'user', pass: 'p@ss' }])
    expect(p.node).toEqual({ HTTP_PROXY: 'http://user:p%40ss@proxy.local:3128', HTTPS_PROXY: 'proxy.local:3129' })
  })
  it('NO_PROXY: a domain with its subdomains, a suffix, addresses as they are', () => {
    const p = proxySetup({ HTTPS_PROXY: 'http://p:1', NO_PROXY: 'corp.local, .inner.test,10.0.0.0/8 localhost' })!
    expect(p.bypass).toBe('corp.local,*.corp.local,*.inner.test,10.0.0.0/8,localhost')
  })
  it('NO_PROXY=* — straight to every site', () => {
    expect(proxySetup({ HTTP_PROXY: 'http://p:1', NO_PROXY: '*' })).toMatchObject({ rules: 'direct://', bypass: '', logins: [] })
  })
  it('a variable by name, any case', () => {
    expect(envValue({ http_proxy: ' x ' }, 'HTTP_PROXY')).toBe('x')
    expect(envValue({ HTTP_PROXY: '' }, 'HTTP_PROXY')).toBeUndefined()
  })
})

describe("a note's browser zoom", () => {
  it('kept as a line only when not 100 %, read back within bounds', () => {
    expect(parseBrowserBody('url: https://a.test\nheight: 400').zoom).toBe(100)
    expect(browserBody({ tabs: ['https://a.test'], active: 0, height: 400, zoom: 100 })).not.toContain('zoom')
    const body = browserBody({ tabs: ['https://a.test'], active: 0, height: 400, zoom: 80 })
    expect(body).toContain('zoom: 80')
    expect(parseBrowserBody(body).zoom).toBe(80)
    expect(parseBrowserBody('zoom: 900').zoom).toBe(300)
  })
})

describe("the status line's word about a tab", () => {
  const now = 1_000_000_000
  it('how long ago, short', () => {
    expect(agoShort(undefined, now)).toBe('—')
    expect(agoShort(now - 500, now)).toBe('сейчас')
    expect(agoShort(now - 12_000, now)).toBe('12 с')
    expect(agoShort(now - 5 * 60_000, now)).toBe('5 мин')
    expect(agoShort(now - 3 * 3600_000, now)).toBe('3 ч')
  })
  it('memory, short', () => {
    expect(memoryShort(undefined)).toBe('—')
    expect(memoryShort(84 * 1024)).toBe('84 МБ')
    expect(memoryShort(1.25 * 1024 * 1024)).toBe('1,3 ГБ')
  })
})
