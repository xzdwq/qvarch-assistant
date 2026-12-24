import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright-core'
import type { PageLook } from '../../src/shared/browser/pageLook'

/**
 * An agent's look and search on a page as big as a real board (thousands of elements, cards alike, their buttons named
 * the same), in a real page (the installed Edge, headless): the page is not kept busy — it stood for minutes once.
 */
type InPage = { look: { lookAtPage: () => PageLook }; agent: { queryCss: (r: ParentNode, s: string) => Element[]; waitFor: (c: unknown) => Promise<{ ok: boolean }> } }
let browser: Browser
let page: Page
beforeAll(async () => {
  const bundle = async (entry: string, globalName: string) => (await build({ entryPoints: [entry], bundle: true, format: 'iife', globalName, write: false, platform: 'browser', target: 'es2020' })).outputFiles[0].text
  const scripts = await Promise.all([bundle('src/preload/recorder/pageLook.ts', 'look'), bundle('src/preload/agentDom.ts', 'agent')])
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  page = await browser.newPage()
  await page.setContent('<!doctype html><body></body>')
  await page.evaluate(() => {
    const deep = 20
    const card = (i: number) => `<div data-testid="card"><div><div role="button" aria-label="Card K-${i}"><span>Task ${i % 4}</span></div><a href="/k/${i}" data-testid="key"><span>K-${i}</span></a>
      <button data-testid="more" aria-label="More"><svg></svg></button><button aria-label="Priority"><svg></svg></button><button><img alt=""></button><button>Yes</button>${'<div><span></span>'.repeat(deep)}t${'</div>'.repeat(deep)}</div></div>`
    document.body.innerHTML = `${'<div>'.repeat(20)}<input placeholder="Search">${Array.from({ length: 60 }, (_, i) => card(i)).join('')}${'</div>'.repeat(20)}`
  })
  for (const content of scripts) await page.addScriptTag({ content })
}, 60_000)
afterAll(async () => {
  await browser?.close()
}, 30_000)

describe('a big page', () => {
  it('a look has time for all it shows, each with a locator that finds it alone', async () => {
    const l = await page.evaluate(() => (window as unknown as InPage).look.lookAtPage())
    // (out of time, the look would stop short of its limit)
    expect(l.items.length).toBe(120)
    expect(l.more).toBeGreaterThan(100)
    const run = (code: string) => new Function('page', `return ${code}`)(page) as ReturnType<Page['locator']>
    for (const i of [l.items[1], l.items[4], l.items[60], l.items[119]]) expect(await run(i.loc).count(), i.loc).toBe(1)
  }, 20_000)
  it.each(['div:has(:text-is("K-7"))', 'div:has-text("K-7") div:has-text("Task") span:visible', ':text("K-7")', 'div div div div:not(:has-text("K-7"))'])('%s — at once', async (sel) => {
    const mine = await page.evaluate((s) => {
      const at = performance.now()
      const n = (window as unknown as InPage).agent.queryCss(document, s).length
      return { n, ms: performance.now() - at }
    }, sel)
    expect(mine.ms).toBeLessThan(3000)
    expect(mine.n).toBe(await page.locator(sel).count())
  }, 30_000)
})
