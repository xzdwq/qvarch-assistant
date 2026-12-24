import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright-core'
import { isPlaywrightCss, parsePlaywrightCss } from '../../src/shared/browser/playwrightCss'

describe('parsePlaywrightCss', () => {
  it('the browser’s own part stays CSS, the rest are tests', () => {
    expect(parsePlaywrightCss('div.a > select:has(option:text-is("Ready, (all)")):not(.x), b:visible')).toEqual([
      [
        { rel: ' ', css: 'div.a', tests: [] },
        { rel: '>', css: 'select:not(.x)', tests: [{ by: 'nested', how: 'has', list: [[{ rel: ' ', css: 'option', tests: [{ by: 'text', how: 'text-is', text: 'Ready, (all)', flags: '' }] }]] }] },
      ],
      [{ rel: ' ', css: 'b', tests: [{ by: 'visible' }] }],
    ])
  })
  it('plain CSS is left to the browser; what is not closed — said', () => {
    expect(['a:hover', '.has-text', 'li:nth-child(2n + 1)', 'a:visited'].map(isPlaywrightCss)).toEqual([false, false, false, false])
    expect(() => parsePlaywrightCss('a:has-text("x)')).toThrow('не закрыто')
    expect(() => parsePlaywrightCss('a:visible,')).toThrow('пусто')
  })
})

/** Found by the page's side as by Playwright itself, on one page (the installed Edge, headless). */
describe('queryCss finds what Playwright does', () => {
  let browser: Browser
  let page: Page
  beforeAll(async () => {
    const js = (await build({ entryPoints: ['src/preload/agentDom.ts'], bundle: true, format: 'iife', globalName: '__agent', write: false, platform: 'browser', target: 'es2020' })).outputFiles[0].text
    browser = await chromium.launch({ channel: 'msedge', headless: true })
    page = await browser.newPage()
    await page.setContent(`<!doctype html><meta charset="utf-8"><body>
      <form id="f"><label>Кто <select id="who"><option>Анна</option></select></label><label>Статус <select id="state"><option>On hold</option><option>Ready  To Test</option></select></label>
      <input id="send" type="submit" value="Отправить"></form>
      <ul id="u"><li id="l1" class="row"><b id="b1">Первый</b> пункт<button id="x1" title="a, b > c">Изменить</button></li><li id="l2" class="row" style="display:none">Второй</li><li id="l3" class="row"><i id="i3"></i><button id="x3">изменить всё</button></li></ul>
      <p id="p"><script>var s = "секрет"</script>Текст</p></body>`)
    await page.addScriptTag({ content: js })
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
  }, 30_000)
  let mine: (sel: string) => Promise<string[]>
  beforeEach(() => {
    mine = (sel) => page.evaluate((s) => ((window as any).__agent.queryCss(document, s) as Element[]).map((e) => e.id || e.tagName), sel)
  })

  it.each([
    'select:has(option:text-is("Ready To Test"))',
    'select:has(option:text-is("ready to test"))',
    'li:has-text("ИЗМЕНИТЬ")',
    'button:text("изменить")',
    'button:text-is("Изменить")',
    ':text("Первый")',
    '#u :text-matches("^изменить", "i")',
    'li:visible',
    'li:not(:visible)',
    'i:visible',
    'li:visible > button',
    'ul li:has(> button:has-text("всё"))',
    'i + button:has-text("всё")',
    'b ~ button:visible',
    'li:has(+ li:has-text("Второй"))',
    'button:has-text("всё"), b:has-text("Первый")',
    'button[title="a, b > c"]:visible',
    'input:has-text("Отправить")',
    'p:has-text("секрет")',
    ':is(b, i:visible):text("Первый")',
    'css=li.row',
    'xpath=//li[.//button]',
    '//select/option',
  ])('%s', async (sel) => {
    const theirs = await page.locator(sel).evaluateAll((l) => l.map((e) => e.id || e.tagName))
    expect(await mine(sel)).toEqual(theirs)
  })
  it('an XPath inside what was found before it', async () => {
    const of = (loc: string) => page.evaluate((s) => ((window as any).__agent.findAll(s).els as Element[]).map((e) => e.id), loc)
    expect(await of(`page.locator('#l3').locator('xpath=//button')`)).toEqual(['x3'])
    expect(await of(`page.locator('#l3').locator('xpath=.//*[self::button]')`)).toEqual(['x3'])
  })
})
