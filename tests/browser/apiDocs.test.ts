import vm from 'node:vm'
import type { WebContents } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserTab } from '../../src/shared/browser'
import { lookScript, type PageLook } from '../../src/main/browser/apiDocs/viewers'
import { watchApiDocs } from '../../src/main/browser/apiDocs/watch'
import { findSwagger } from '../../src/main/browser/swaggerFind'

const SPEC = '{"openapi":"3.1.0","paths":{}}'
interface FakePage {
  url: string
  /** What a selector finds (the parts of a selector list are looked up one by one). */
  found?: Record<string, object>
  scripts?: Array<{ src?: string; textContent?: string }>
  window?: Record<string, unknown>
  loaded?: string[]
}
/** The look run in a page made of what it asks about. */
function run(p: FakePage, script: string): PageLook {
  const document = {
    baseURI: p.url,
    scripts: (p.scripts ?? []).map((s) => ({ src: '', textContent: '', ...s })),
    querySelector: (sel: string) => sel.split(',').map((s) => p.found?.[s.trim()]).find(Boolean) ?? null,
  }
  const ctx = { ...p.window, document, location: { href: p.url }, performance: { getEntriesByType: () => (p.loaded ?? []).map((name) => ({ name })) }, URL }
  return vm.runInNewContext(script, Object.assign(ctx, { window: ctx })) as PageLook
}
const look = (p: FakePage) => JSON.parse(JSON.stringify(run(p, lookScript(false)))) as PageLook

describe('the viewers of an API description', () => {
  it('Swagger UI: the definition shown first, the others by their names', () => {
    const ui = {
      specSelectors: { url: () => '/b.json', specJson: () => ({ toJS: () => ({ openapi: '3.0.0' }) }) },
      getConfigs: () => ({ urls: [{ name: 'A', url: '/a.json' }, { name: 'B', url: '/b.json' }] }),
    }
    expect(look({ url: 'https://h.test/docs', window: { ui } })).toMatchObject({ viewer: 'Swagger UI', docs: [{ title: 'B', url: '/b.json', spec: '{"openapi":"3.0.0"}' }, { title: 'A', url: '/a.json' }] })
  })
  it('Scalar by a tag: its address, its configuration, a description inside it', () => {
    const tag = (dataset: object, textContent = '') => ({ 'script#api-reference': { dataset, textContent } })
    expect(look({ url: 'https://h.test/', found: tag({ url: '/o.json' }) })).toMatchObject({ viewer: 'Scalar', docs: [{ url: '/o.json' }] })
    expect(look({ url: 'https://h.test/', found: tag({ configuration: JSON.stringify({ sources: [{ title: 'A', url: '/a' }, { content: { openapi: '3.1.0' } }] }) }) }).docs).toEqual([{ title: 'A', url: '/a' }, { spec: '{"openapi":"3.1.0"}' }])
    expect(look({ url: 'https://h.test/', found: tag({}, ` ${SPEC} `) }).docs).toEqual([{ spec: SPEC }])
  })
  it('Scalar by a call in a script: the addresses it names, not its proxy', () => {
    const textContent = "Scalar.createApiReference('#app', { proxyUrl: 'https://p.test', sources: [{ url: '/a.json' }, { \"url\": \"/b.json\" }] })"
    expect(look({ url: 'https://h.test/', scripts: [{ textContent }] })).toMatchObject({ viewer: 'Scalar', docs: [{ url: '/a.json' }, { url: '/b.json' }] })
  })
  it('Scalar in a bundle: known by its markup, its description among what the page loaded (behind its proxy too)', () => {
    const l = look({ url: 'https://h.test/', found: { '.scalar-app': {} }, loaded: ['https://h.test/app.js', 'https://h.test/data.json', 'https://proxy.test/?scalar_url=https%3A%2F%2Fapi.test%2Fopenapi%2Fv1.json', 'https://h.test/swagger.css'] })
    expect(l).toMatchObject({ viewer: 'Scalar', docs: [], loaded: ['https://api.test/openapi/v1.json', 'https://h.test/data.json'] })
  })
  it('Redoc; an ordinary page', () => {
    expect(look({ url: 'https://h.test/', found: { 'redoc[spec-url]': { getAttribute: () => 'r.yaml' } } })).toMatchObject({ viewer: 'Redoc', docs: [{ url: 'r.yaml' }] })
    expect(look({ url: 'https://h.test/', scripts: [{ textContent: 'let a' }] }).viewer).toBeUndefined()
  })
})

/** A tab's page with frames. */
function fakeWc(pages: FakePage[]) {
  const on = new Map<string, Array<(...a: never[]) => void>>()
  const add = (e: string, f: (...a: never[]) => void) => on.set(e, [...(on.get(e) ?? []), f])
  const [mainFrame, ...rest] = pages.map((p) => ({ executeJavaScript: async (s: string) => run(p, s) }))
  const wc = { on: add, once: add, isDestroyed: () => false, getURL: () => pages[0].url, mainFrame: Object.assign(mainFrame, { framesInSubtree: [mainFrame, ...rest] }) }
  return { wc: wc as unknown as WebContents, fire: (e: string, ...a: unknown[]) => on.get(e)?.forEach((f) => f(...(a as never[]))) }
}
const PLAIN: FakePage = { url: 'https://site.test/portal' }

describe('the description behind a page', () => {
  it('a viewer in a frame of another site: its addresses count from the frame', async () => {
    const asked: string[] = []
    const { wc } = fakeWc([PLAIN, { url: 'https://docs.test/ref/index.html', found: { 'script#api-reference': { dataset: { configuration: '{"sources":[{"title":"A","url":"a.json"},{"title":"B","url":"b.json"}]}' }, textContent: '' } } }])
    const fetch = async (u: string) => (asked.push(u), new Response(SPEC))
    expect(await findSwagger(wc, fetch)).toEqual({ url: 'https://docs.test/ref/a.json', text: SPEC, docs: [{ title: 'A', url: 'https://docs.test/ref/a.json' }, { title: 'B', url: 'https://docs.test/ref/b.json' }] })
    expect(asked).toEqual(['https://docs.test/ref/a.json'])
    expect(await findSwagger(wc, fetch, 'https://docs.test/ref/b.json')).toEqual({ url: 'https://docs.test/ref/b.json', text: SPEC })
  })
  it('none named: taken from what the page loaded', async () => {
    const { wc } = fakeWc([{ ...PLAIN, found: { '.scalar-app': {} }, loaded: ['https://site.test/config.json', 'https://site.test/openapi/v1.json'] }])
    expect(await findSwagger(wc, async (u) => new Response(u.includes('openapi') ? SPEC : '{}'))).toMatchObject({ url: 'https://site.test/openapi/v1.json' })
  })
})

describe('a tab watched', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  it('named once the viewer is drawn, in any frame; forgotten with the page', async () => {
    const frame: FakePage = { url: 'https://docs.test/' }
    const { wc, fire } = fakeWc([PLAIN, frame])
    const t = {} as BrowserTab
    const changed = vi.fn()
    watchApiDocs(wc, t, changed)
    fire('did-frame-finish-load')
    await vi.advanceTimersByTimeAsync(600)
    expect(t.apiDocs).toBeUndefined()
    frame.found = { '.swagger-ui': {} }
    await vi.advanceTimersByTimeAsync(3000)
    expect(t.apiDocs).toBe('Swagger UI')
    fire('did-start-navigation', { isMainFrame: true, isSameDocument: false })
    expect(t.apiDocs).toBeUndefined()
    expect(changed).toHaveBeenCalledTimes(2)
  })
})
