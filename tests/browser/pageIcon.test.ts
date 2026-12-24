import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'
import { PageIcon } from '../../src/main/browser/pageIcon'
import type { Tab } from '../../src/main/browser/tab'

/** A tab whose page's events are made up; its icons come from `answers` when let (`give`). */
const A = 'https://a.test/'
const B = 'https://b.test/'
const pic = (name: string) => `data:image/png;base64,${name}`
function setup() {
  const wc = new EventEmitter()
  const waiting = new Map<string, (r: unknown) => void>()
  const tab = { t: { id: 't', url: A }, view: { webContents: wc } } as unknown as Tab
  const ses = { fetch: (src: string) => new Promise((done) => waiting.set(src, done)) }
  tab.icon = new PageIcon({ ses, changed: () => undefined } as never, tab)
  const start = (url: string) => wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url })
  const arrive = (url: string) => ((tab.t.url = url), wc.emit('did-navigate', {}, url))
  const told = async (...icons: string[]) => (wc.emit('page-favicon-updated', {}, icons), await tick())
  const give = async (src: string, status: number, body = '') => (waiting.get(src)!({ ok: status === 200, status, headers: new Headers({ 'content-type': 'image/png' }), arrayBuffer: async () => new TextEncoder().encode(body).buffer }), await tick())
  return { wc, tab, t: tab.t, start, arrive, told, give }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe("a page's icon is never another page's", () => {
  it('the old page tells of its icon while the next one is on its way: not taken', async () => {
    const { tab, t, start, arrive, told } = setup()
    start(A), arrive(A)
    await told(pic('AA'))
    expect(t.favicon).toBe(pic('AA'))
    // (an address typed: the tab's address is the next one's at once)
    tab.icon!.leave(B, true)
    t.url = B
    await told(pic('AA'))
    expect(t.favicon).toBeUndefined()
    start(B)
    await told(pic('AA'))
    arrive(B)
    expect(t.favicon).toBeUndefined()
    await told(pic('BB'))
    expect(t.favicon).toBe(pic('BB'))
  })
  it('its picture comes after the next page is asked for, or after a newer one: dropped', async () => {
    const { tab, t, start, arrive, told, give } = setup()
    start(A), arrive(A)
    await told('https://a.test/old.png')
    await told('https://a.test/new.png')
    await give('https://a.test/new.png', 200, 'new')
    const icon = t.favicon
    await give('https://a.test/old.png', 200, 'old')
    expect(t.favicon).toBe(icon)
    await told('https://a.test/late.png')
    tab.icon!.leave(B, true)
    t.url = B
    await give('https://a.test/late.png', 200, 'late')
    expect(t.favicon).toBeUndefined()
  })
  it('the next page never came (a download): the old one keeps its icon; failed at another address — none', async () => {
    const { wc, t, start, arrive, told } = setup()
    start(A), arrive(A)
    await told(pic('AA'))
    start('https://a.test/file.zip')
    wc.emit('did-stop-loading')
    expect(t.favicon).toBe(pic('AA'))
    start(B)
    t.url = B
    wc.emit('did-stop-loading')
    expect(t.favicon).toBeUndefined()
  })
  it('no such file — it has none; the server or the network failed — not known', async () => {
    const { t, start, arrive, told, give } = setup()
    start(A), arrive(A)
    await told('https://a.test/i.png')
    await give('https://a.test/i.png', 503)
    expect(t.favicon).toBeUndefined()
    await told('https://a.test/i.png')
    await give('https://a.test/i.png', 404)
    expect(t.favicon).toBe('')
  })
  it('the address asked for is kept through a sign-in on another site, till its own site is reached', async () => {
    const { tab, t, start, arrive, told } = setup()
    tab.icon!.leave(A, true)
    start(A), arrive('https://sso.test/login')
    await told(pic('SS'))
    start('https://a.test/callback'), arrive('https://a.test/home')
    expect(t.from).toBe(A)
    await told(pic('AA'))
    start('https://a.test/next'), arrive('https://a.test/next')
    expect(t.from).toBe('https://a.test/next')
  })
})
