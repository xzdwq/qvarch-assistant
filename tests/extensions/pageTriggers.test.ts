import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from 'playwright-core'
import { pageTriggers } from '../../src/main/extensions/pageTriggers'

/** An extension's triggers on a site's page (pageTriggers), run in a real page (the installed Edge, headless). */
let browser: Browser
let page: Page
beforeAll(async () => {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  page = await browser.newPage()
  // (a strict site: no inline styles, no HTML from strings)
  await page.route('https://site.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', headers: { 'content-security-policy': "default-src 'none'; script-src 'none'; style-src 'none'; require-trusted-types-for 'script'" }, body: '<!doctype html><title>t</title><main></main>' }),
  )
}, 60_000)
afterAll(async () => {
  await browser?.close()
}, 30_000)
beforeEach(async () => {
  await page.goto('https://site.test/board')
  await page.evaluate(`window.log = []; window.qa = (${pageTriggers.toString()})({ name: 'Моё' })`)
  await page.evaluate(() => {
    const w = window as any
    w.card = (id: string, status = 'new') => {
      const el = document.createElement('div')
      el.className = 'card'
      el.id = id
      el.dataset.status = status
      el.append(`Задача ${id}`)
      document.querySelector('main')!.append(el)
      return el
    }
  })
})
const log = () => page.evaluate(() => (window as any).log as unknown[])
const run = (code: string) => page.evaluate(code)
const settled = () => page.waitForTimeout(80)

describe('qa.each', () => {
  it('the elements there and the ones coming, each once; stopped — no more', async () => {
    await run(`card('a'); window.stop = qa.each('.card', (el) => log.push(el.id)); undefined`)
    await run(`card('b').append('x'); document.getElementById('a').dataset.z = 1; const box = document.createElement('p'); const c = card('c'); box.append(c); document.body.append(box)`)
    await settled()
    expect(await log()).toEqual(['a', 'b', 'c'])
    await run(`stop(); card('d'); undefined`)
    await settled()
    expect(await log()).toEqual(['a', 'b', 'c'])
  })
  it('one handler’s error does not stop the others', async () => {
    await run(`card('a'); card('b'); qa.each('.card', (el) => { log.push(el.id); if (el.id === 'a') throw new Error('x') }); undefined`)
    expect(await log()).toEqual(['a', 'b'])
  })
})

describe('qa.watch', () => {
  it('a value changed — told with the one before; the first value is no change', async () => {
    await run(`card('a'); qa.watch('.card', (el) => el.dataset.status, (el, now, was) => log.push([el.id, was, now])); undefined`)
    await run(`card('b', 'done'); undefined`)
    await settled()
    expect(await log()).toEqual([])
    await run(`document.getElementById('a').dataset.status = 'work'; undefined`)
    await settled()
    expect(await log()).toEqual([['a', 'new', 'work']])
  })
  it('a text typed anew in place is seen', async () => {
    await run(`card('a'); qa.watch('.card', (el) => el.textContent, (el, now) => log.push(now)); document.getElementById('a').firstChild.data = 'другой'; undefined`)
    await settled()
    expect(await log()).toEqual(['другой'])
  })
})

describe('qa.onOpen', () => {
  it('now and at every new address, no reload needed', async () => {
    await run(`qa.onOpen((url) => log.push(new URL(url).pathname)); history.pushState({}, '', '/card/1'); undefined`)
    await settled()
    await run(`history.replaceState({ same: 1 }, ''); undefined`)
    await settled()
    expect(await log()).toEqual(['/board', '/card/1'])
  })
})

describe('qa.button', () => {
  const button = () => page.locator('#a').getByRole('button', { name: 'В работу' })
  const put = (fn: string, spec = '') =>
    run(`const el = card('a'); el.addEventListener('click', () => log.push('card')); el.addEventListener('mousedown', () => log.push('down')); window.off = qa.button(el, { text: 'В работу' ${spec} }, ${fn}); undefined`)
  it('a person’s click runs it with its element; the card under it is not clicked', async () => {
    await put(`(el) => { log.push('run ' + el.id) }`)
    await button().click()
    expect(await log()).toEqual(['run a'])
  })
  it('the keyboard works; a script’s click does not', async () => {
    await put(`() => { log.push('run') }`)
    await run(`document.querySelector('#a > :last-child').shadowRoot?.querySelector('button')?.click(); document.querySelector('#a > :last-child').click(); undefined`)
    expect(await log()).not.toContain('run')
    await run(`log.length = 0; undefined`)
    await button().focus()
    await page.keyboard.press('Enter')
    expect(await log()).toEqual(['run'])
  })
  it('busy while it works; done and failed are shown, then it is as before', async () => {
    await put(`() => new Promise((ok, no) => { window.ok = ok; window.no = no })`)
    await button().click()
    expect(await page.locator('#a').getByRole('button').isDisabled()).toBe(true)
    await run(`ok(); undefined`)
    await page.locator('#a').getByRole('button', { name: 'Готово' }).waitFor()
    await button().waitFor({ timeout: 5000 })
    await button().click()
    await run(`no(new Error('нет доступа')); undefined`)
    await page.locator('#a').getByRole('button', { name: 'Ошибка' }).waitFor()
    expect(await page.locator('#a').getByRole('button').getAttribute('title')).toContain('нет доступа')
  })
  it('the site drew the card anew: the button is back, once', async () => {
    await put(`() => undefined`)
    await run(`document.getElementById('a').replaceChildren('перерисована'); undefined`)
    await settled()
    expect(await button().count()).toBe(1)
    await run(`off(); undefined`)
    await settled()
    expect(await button().count()).toBe(0)
  })
  it('the card replaced by the site: no old button stays beside', async () => {
    await run(`qa.each('.card', (el) => qa.button(el, { text: 'В работу', place: 'after' }, () => log.push(el.isConnected))); card('a'); undefined`)
    await settled()
    for (let i = 0; i < 3; i++) {
      await run(`{ const was = document.getElementById('a'); const el = was.cloneNode(true); was.replaceWith(el) } undefined`)
      await settled()
    }
    const all = page.getByRole('button', { name: 'В работу' })
    expect(await all.count()).toBe(1)
    await all.click()
    expect(await log()).toEqual([true])
  })
  it('the card moved elsewhere: its button goes with it; two buttons of one card stay at rest', async () => {
    await run(`const el = card('a'); card('b'); qa.button(el, { text: 'раз', place: 'after' }, () => undefined); qa.button(el, { text: 'два', place: 'after' }, () => undefined); undefined`)
    await run(`const col = document.createElement('section'); document.body.append(col); col.append(document.getElementById('a')); undefined`)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => [document.querySelector('section')!.children.length, document.querySelector('main')!.children.length])).toEqual([3, 1])
    await run(`window.moves = 0; new MutationObserver(() => window.moves++).observe(document, { childList: true, subtree: true }); document.body.append('x'); undefined`)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => (window as any).moves)).toBe(1)
  })
  it('a site that keeps taking it away does not hang the page', async () => {
    await put(`() => undefined`)
    await run(`new MutationObserver(() => { if (document.getElementById('a').childNodes.length > 1) document.getElementById('a').replaceChildren('x') }).observe(document.getElementById('a'), { childList: true }); document.getElementById('a').replaceChildren('x'); undefined`)
    await page.waitForTimeout(600)
    expect(await page.evaluate(() => 1 + 1)).toBe(2)
  })
  it('its places: first inside, before, after', async () => {
    await run(`const el = card('a'); for (const place of ['start', 'before', 'after']) qa.button(el, { text: place, place }, () => undefined); undefined`)
    expect(await page.evaluate(() => { const a = document.getElementById('a')!; return [a.firstChild instanceof HTMLElement, a.previousSibling instanceof HTMLElement, a.nextSibling instanceof HTMLElement] })).toEqual([true, true, true])
  })
  it('styled where the site’s policy forbids inline styles', async () => {
    await put(`() => undefined`)
    expect(await button().evaluate((b) => getComputedStyle(b).cursor)).toBe('pointer')
  })
})
