import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { WebContents } from 'electron'
import { chromium, type Browser, type Page } from 'playwright-core'
import { PageLink, type PageLinkDeps } from '../../src/main/extensions/pageLink'

/** What an extension's page script writes to its console and fails with reaches the extension's log (ext_log, the editor). */
const URL_ = 'https://site.test/board'
const lines: Array<{ level: string; from: string; text: string }> = []

/** A page as main sees it: the script main puts in — kept. */
function linkOf(js: string) {
  const put: string[] = []
  const wc = { id: 1, getURL: () => URL_, once: () => undefined, insertCSS: async () => '', executeJavaScript: async (code: string) => void put.push(code) } as unknown as WebContents
  const x = { id: 'x1', name: 'Моё', on: true, sites: ['site.test'], css: '', js, background: '' }
  const link = new PageLink({
    store: { list: () => [x], get: (id: string) => (id === 'x1' ? x : undefined) },
    controls: { dropTab: () => undefined },
    host: {},
    tabOf: () => 't1',
    pageOf: () => wc,
    log: (_id: string, line: (typeof lines)[number]) => void lines.push(line),
  } as unknown as PageLinkDeps)
  link.apply(wc)
  return { link, wc, code: put[0], token: /connect\("x1", "([^"]+)"\)/.exec(put[0])![1] }
}
beforeEach(() => void (lines.length = 0))

describe('a page script’s line taken by main', () => {
  it('with its own token only; a level it does not know — none; a long text cut', () => {
    const { link, wc, token } = linkOf('1')
    link.pageLog(wc, 'x1', token, 'warn', 'доска старая')
    link.pageLog(wc, 'x1', 'чужой', 'warn', 'нет')
    link.pageLog(wc, 'x1', token, 'constructor', 'нет')
    link.pageLog(wc, 'x1', token, 'log', { a: 1 })
    link.pageLog(wc, 'x1', token, 'error', 'я'.repeat(50_000))
    expect(lines.map((l) => [l.level, l.from, l.text.length])).toEqual([['warn', URL_, 12], ['error', URL_, 20_000]])
  })
})

describe('the script put into a page', () => {
  let browser: Browser
  let page: Page
  beforeAll(async () => {
    browser = await chromium.launch({ channel: 'msedge', headless: true })
    page = await browser.newPage()
    await page.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><main><p class="card" id="a">А</p></main>' }))
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
  }, 30_000)

  /** The script run in a real page; what it said to its link. */
  async function said(js: string, press = false): Promise<unknown[]> {
    await page.goto(URL_)
    await page.evaluate(`window.said = []; window.__qaExt = { connect: () => ({ log: (level, text) => said.push([level, text]) }) }; undefined`)
    await page.evaluate(`${linkOf(js).code}; undefined`)
    if (press) await page.locator('[data-qa-button] button').click()
    await page.waitForTimeout(60)
    return page.evaluate('window.said') as Promise<unknown[]>
  }

  it('its console: texts, objects, an element, an error — as words', async () => {
    const js = `const loop = {}; loop.me = loop
      console.log('ключ', { a: 1 }, null, undefined); console.info(document.querySelector('.card')); console.warn(new Error('нет доступа')); console.debug(loop)`
    expect(await said(js)).toEqual([['log', 'ключ {"a":1} null undefined'], ['log', '<p#a.card>'], ['warn', 'Error: нет доступа'], ['log', '[object Object]']])
  })
  it('its failure at start, in a trigger, in a pressed button', async () => {
    expect(await said(`throw new Error('сразу')`)).toEqual([['error', expect.stringContaining('Error: сразу')]])
    expect(await said(`qa.each('.card', () => { throw new Error('в each') })`)).toEqual([['error', expect.stringContaining('Error: в each')]])
    expect(await said(`qa.each('.card', el => qa.button(el, { text: 'Ок' }, async () => { throw new Error('Заполните поля') }))`, true)).toEqual([['error', expect.stringMatching(/Ок.*Заполните поля/)]])
  })
  it('the site’s own console is not touched, and the link’s log is no part of qa', async () => {
    expect(await said(`setTimeout(() => window.console.log('сайт')); console.log(typeof qa.log, typeof qa.each)`)).toEqual([['log', 'undefined function']])
  })
})
