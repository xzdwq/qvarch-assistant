import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { build } from 'esbuild'
import { chromium, type Browser, type Locator, type Page } from 'playwright-core'

/**
 * The whole recording (pwRecorder.ts, Electron's side made up) in a real page (the installed Edge, headless): a person's
 * clicks and typing inside web components and in editors come out as lines — whose locators find that very element.
 */
let browser: Browser
let page: Page
let bundle: string
beforeAll(async () => {
  const electron = `const on = {}; window.__acts = []; window.__rec = (ch, v) => on[ch]?.({}, v)
export const ipcRenderer = { send: (_c, a) => window.__acts.push(a), on: (c, f) => { on[c] = f }, invoke: async () => null }
export const webUtils = { getPathForFile: (f) => 'C:/files/' + f.name }`
  const out = await build({
    entryPoints: ['src/preload/pwRecorder.ts'],
    bundle: true,
    format: 'iife',
    write: false,
    platform: 'browser',
    target: 'es2022',
    plugins: [
      {
        name: 'electron-made-up',
        setup(b) {
          b.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'made-up' }))
          b.onLoad({ filter: /.*/, namespace: 'made-up' }, () => ({ contents: electron }))
        },
      },
    ],
  })
  bundle = out.outputFiles[0].text
  browser = await chromium.launch({ channel: 'msedge', headless: true })
}, 60_000)
afterAll(() => browser?.close(), 30_000)
beforeEach(async () => {
  await page?.close()
  page = await browser.newPage()
})

/** The page opened with the recording on; `shadow` — each host's (by its id) own tree. */
async function open(html: string, shadow: Record<string, string> = {}): Promise<void> {
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`)
  await page.evaluate((s) => {
    for (const [id, inner] of Object.entries(s)) document.getElementById(id)!.attachShadow({ mode: 'open' }).innerHTML = inner
  }, shadow)
  await page.addScriptTag({ content: bundle })
  const { PAGE_CHANNELS } = await import('../../src/shared/browser/pageChannels')
  await page.evaluate((ch) => (window as any).__rec(ch, true), PAGE_CHANNELS.rec)
}
type Act = { code: string; files?: { loc: string; paths: string[] } }
/** The lines so far, the typing not written yet too. */
async function lines(): Promise<Act[]> {
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  return page.evaluate(() => (window as any).__acts as Act[])
}
const codeOf = (a: Act) => a.code.replace(/ \/\/ шаг:.*$/, '')
/** The element a line acts on: exactly one, with this mark. */
async function actsOn(code: string, mark: string): Promise<void> {
  const loc = new Function('page', `return ${code.replace(/^await /, '').replace(/\.(click|fill|press|selectOption)\((?:[^()]|\\.)*\)$/, '')}`)(page) as Locator
  expect(await loc.count(), code).toBe(1)
  expect(await loc.getAttribute('data-mark'), code).toBe(mark)
}

describe('recording inside web components', () => {
  it('a click and typing: the inner button and field, not the component', async () => {
    await open('<x-form id="one"></x-form><x-form id="two"></x-form>', {
      one: '<button data-mark="b1"><span>Сохранить</span></button><label for="n">Имя</label><input id="n" data-mark="f1">',
      two: '<button data-mark="b2"><span>Сохранить</span></button><label for="n">Имя</label><input id="n" data-mark="f2">',
    })
    await page.locator('[data-mark="b2"] span').click()
    await page.locator('[data-mark="f2"]').pressSequentially('Болт')
    const codes = (await lines()).map(codeOf)
    expect(codes).toHaveLength(2)
    expect(codes[0]).toMatch(/getByRole\('button', \{ name: 'Сохранить', exact: true \}\)\.click\(\)$/)
    expect(codes[1]).toMatch(/\.fill\('Болт'\)$/)
    await actsOn(codes[0], 'b2')
    await actsOn(codes[1], 'f2')
  })
  it('a component inside a component', async () => {
    await open('<x-a id="a"></x-a>', { a: '<x-b id="b"></x-b><button>Другая</button>' })
    await page.evaluate(() => {
      document.getElementById('a')!.shadowRoot!.getElementById('b')!.attachShadow({ mode: 'open' }).innerHTML = '<button data-mark="deep">Открыть</button>'
    })
    await page.locator('[data-mark="deep"]').click()
    const [a] = await lines()
    await actsOn(codeOf(a), 'deep')
  })
  it('a native list and a file field (their «change» stays inside): written once', async () => {
    await open('<x-a id="a"></x-a>', { a: '<select data-mark="s"><option value="1">Один</option><option value="2">Два</option></select><input type="file" data-mark="file">' })
    await page.locator('select').focus()
    await page.keyboard.press('ArrowDown')
    const picked = (await lines()).map(codeOf).filter((c) => c.includes('selectOption'))
    expect(picked).toHaveLength(1)
    expect(picked[0]).toMatch(/\.selectOption\('2'\)$/)
    await actsOn(picked[0], 's')
  })
  it('a field of the page itself: as before', async () => {
    await open('<label>Имя<input data-mark="f"></label><select data-mark="s"><option value="1">Один</option><option value="2">Два</option></select>')
    await page.locator('[data-mark="f"]').pressSequentially('Болт')
    await page.locator('select').focus()
    await page.keyboard.press('ArrowDown')
    const codes = (await lines()).map(codeOf)
    expect(codes.filter((c) => c.includes('.fill('))).toEqual(["await page.getByRole('textbox', { name: 'Имя' }).fill('Болт')"])
    expect(codes.filter((c) => c.includes('selectOption'))).toHaveLength(1)
  })
})

describe('recording in an editor (contenteditable)', () => {
  it('typed text is filled in, the editor not found by it', async () => {
    await open('<div contenteditable="true" data-mark="e"><p>Старый текст</p></div>')
    await page.locator('p').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('Новый')
    const codes = (await lines()).map(codeOf)
    expect(codes.at(-1)).toMatch(/\.fill\('Новый'\)$/)
    for (const c of codes) {
      expect(c.replace(/\.fill\(.*$/, '')).not.toMatch(/Старый|Новый/)
      await actsOn(c, 'e')
    }
  })
  it('several editors: by the label, else by the number', async () => {
    await open('<div contenteditable data-mark="e1"></div><div contenteditable data-mark="e2" style="height:40px"></div><div contenteditable aria-label="Описание" data-mark="e3" style="height:40px"></div>')
    await page.locator('[data-mark="e2"]').click()
    await page.keyboard.type('два')
    await page.locator('[data-mark="e3"]').click()
    await page.keyboard.type('три')
    const acts = await lines()
    const fills = acts.filter((a) => a.code.includes('.fill('))
    expect(fills).toHaveLength(2)
    await actsOn(codeOf(fills[0]), 'e2')
    await actsOn(codeOf(fills[1]), 'e3')
    expect(fills[1].code).toContain('поле «Описание»')
  })
  it('an editor inside a web component', async () => {
    await open('<x-a id="a"></x-a>', { a: '<div contenteditable data-mark="e" style="height:40px"></div>' })
    await page.locator('[data-mark="e"]').click()
    await page.keyboard.type('текст')
    const codes = (await lines()).map(codeOf)
    expect(codes.at(-1)).toMatch(/\.fill\('текст'\)$/)
    await actsOn(codes.at(-1)!, 'e')
  })
})

it('over an embedded page the badge says it is not recorded, and stops saying it after', async () => {
  await open('<button>Кнопка</button><iframe style="width:300px;height:200px"></iframe>')
  const badge = () => page.evaluate(() => [...document.querySelectorAll('#qa-pwrec')].map((e) => e.textContent).join(''))
  await page.locator('iframe').hover()
  expect(await badge()).toContain('iframe')
  await page.locator('button').hover()
  expect(await badge()).toBe('● Запись')
})
