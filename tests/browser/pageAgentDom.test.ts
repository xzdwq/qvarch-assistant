import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { build } from 'esbuild'
import { chromium, type Browser, type Page } from 'playwright-core'

/**
 * An AI agent's DOM side of a page (src/preload/agentDom.ts), run in a real page (the installed Edge, headless): the
 * page read as structured text, alike blocks found with a locator that reads them one by one, an element pointed at
 * (and what covers it), what an action changed, waiting, scrolling the box that scrolls.
 */
let browser: Browser
let page: Page
let bundle: string
beforeAll(async () => {
  bundle = (await build({ entryPoints: ['src/preload/agentDom.ts'], bundle: true, format: 'iife', globalName: '__agent', write: false, platform: 'browser', target: 'es2020' })).outputFiles[0].text
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
}, 60_000)
afterAll(async () => {
  await browser?.close()
}, 30_000)

/** A page of the given body, the agent's side put in. */
async function open(html: string): Promise<void> {
  // (the pointer off the elements: left over a new page's element, it would hover it before the test does)
  await page.mouse.move(999, 699)
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`)
  await page.addScriptTag({ content: bundle })
}
/** One of the agent's functions run in the page. */
function call<T>(fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(([f, a]) => (window as unknown as { __agent: Record<string, (...x: unknown[]) => unknown> }).__agent[f as string](...(a as unknown[])), [fn, args] as const) as Promise<T>
}

describe('page_read: structured text, not the DOM', () => {
  it('headings, lists, tables, controls with values; hidden parts left out; a row’s pieces apart', async () => {
    await open(`
      <h1>Заказ</h1>
      <div style="display:flex"><span>Автор</span><span>11 минут назад</span></div>
      <ul><li>первый</li><li>второй <a href="#x">ссылка</a></li></ul>
      <table><tr><th>Имя</th><th>Сумма</th></tr><tr><td>Анна</td><td>10</td></tr></table>
      <label>Имя <input value="Анна"></label>
      <label><input type="checkbox" checked> Согласен</label>
      <select aria-label="Город"><option>Москва</option><option selected>Казань</option></select>
      <button disabled>Сохранить</button>
      <p style="display:none">скрыто</p>
      <script>var secret = 1</script>`)
    const { text } = await call<{ text: string }>('readPage')
    expect(text).toContain('# Заказ')
    expect(text).toContain('Автор 11 минут назад')
    expect(text).toContain('  - первый')
    expect(text).toContain('  - второй [link «ссылка»]')
    expect(text).toContain('| Имя | Сумма |')
    expect(text).toContain('| Анна | 10 |')
    expect(text).toContain('[textbox «Имя» = "Анна"]')
    expect(text).toContain('[checkbox «Согласен» ✓]')
    expect(text).toContain('[combobox «Город» = "Казань"]')
    expect(text).toContain('[button «Сохранить» (недоступна)]')
    expect(text).not.toContain('скрыто')
    expect(text).not.toContain('secret')
  })
  it('alike blocks: said with a locator that finds exactly them; read one record each', async () => {
    const comment = (n: number) => `<div id="comment-${900 + n}" class="c"><b>Автор ${n}</b><p>Комментарий номер ${n} о формате поля</p></div>`
    await open(`<main><h2>Активность</h2><section>${[1, 2, 3, 4].map(comment).join('')}</section></main>`)
    const { text } = await call<{ text: string }>('readPage')
    expect(text).toContain(`(4 похожих блоков — по одному: page_read each=page.locator('[id^="comment-"]'))`)
    const each = await call<{ text: string }>('readEach', `page.locator('[id^="comment-"]')`)
    expect(each.text).toMatch(/^Найдено: 4/)
    expect(each.text).toContain('[2] ')
    expect(each.text).toContain('Комментарий номер 2 о формате поля')
    const part = await call<{ text: string }>('readPage', `page.locator('#comment-903')`)
    expect(part.text).toContain('Комментарий номер 3')
    expect(part.text).not.toContain('Комментарий номер 1')
  })
  it('an article’s paragraphs are text, not records: no hint', async () => {
    await open(`<article>${[1, 2, 3, 4, 5].map((n) => `<p>Абзац номер ${n} обычного текста статьи</p>`).join('')}</article>`)
    const { text } = await call<{ text: string }>('readPage')
    expect(text).toContain('Абзац номер 5')
    expect(text).not.toContain('похожих блоков')
  })
  it('code keeps its lines and is read whole', async () => {
    const lines = Array.from({ length: 400 }, (_, i) => `line ${i}: ${'x'.repeat(20)}`)
    await open(`<pre>${lines.join('\n')}</pre>`)
    const { text } = await call<{ text: string }>('readPage')
    expect(text).toContain('```\nline 0: ')
    expect(text).toContain('\nline 1: ')
    expect(text).toContain('line 399: ')
  })
  it('a heading as `within`: its section, up to the next heading of its level', async () => {
    await open(`<h1>Руководство</h1><p>вступление</p>
      <div class="wrap"><h2>Установка</h2><a href="#i">¶</a></div><p>pip install</p><h3>Подробно</h3><p>флаги</p>
      <div class="wrap"><h2>Настройка</h2></div><p>файл настроек</p>`)
    const { text } = await call<{ text: string }>('readPage', `page.getByRole('heading', { name: 'Установка' })`)
    expect(text).toContain('## Установка')
    expect(text).toContain('pip install')
    expect(text).toContain('### Подробно')
    expect(text).toContain('флаги')
    expect(text).not.toContain('вступление')
    expect(text).not.toContain('Настройка')
    expect(text).not.toContain('файл настроек')
  })
  it('a dialog marked; a locator that finds nothing — said', async () => {
    await open(`<div role="dialog" aria-modal="true"><h2>Удалить?</h2><button>Да</button></div>`)
    expect((await call<{ text: string }>('readPage')).text).toContain('── диалог «Удалить?» ──')
    expect(await call('readPage', `page.getByRole('button', { name: 'Нет такой' })`)).toEqual({ error: expect.stringContaining('Не найдено') })
  })
})

describe('an element pointed at as a person would press it', () => {
  it('found by role / text / filter; several — the first, counted', async () => {
    await open(`<button>Ответить</button><button>Ответить</button><div class="row"><span>Анна</span><button>Изменить</button></div>`)
    expect(await call('targetOf', `page.getByRole('button', { name: 'Ответить' })`)).toMatchObject({ what: 'button «Ответить» (первый из 2)' })
    expect(await call('targetOf', `page.locator('.row').filter({ hasText: 'Анна' }).getByRole('button')`)).toMatchObject({ what: 'button «Изменить»' })
    expect(await call('targetOf', 'Изменить')).toMatchObject({ what: expect.stringContaining('Изменить') })
  })
  it('what covers it is named; one without a size — said', async () => {
    await open(`<button style="position:absolute;top:100px;left:100px">Под окном</button>
      <div role="dialog" aria-label="Окно" style="position:fixed;inset:0;background:#fff8"></div>
      <button style="display:inline-block;width:0;height:0;padding:0;border:0;overflow:hidden">Пусто</button>`)
    expect(await call('targetOf', 'Под окном')).toMatchObject({ covered: 'dialog «Окно»' })
    expect(await call('targetOf', `page.getByRole('button', { name: 'Пусто' })`)).toEqual({ error: expect.stringContaining('не виден') })
  })
  it('a <select>: its option picked by text, the page told', async () => {
    await open(`<select aria-label="Город" onchange="document.title=this.value"><option value="m">Москва</option><option value="k">Казань</option></select>`)
    expect(await call('focusOn', `page.getByLabel('Город')`, 'казань')).toEqual({ what: 'combobox «Город»', chose: 'Казань' })
    expect(await page.title()).toBe('k')
  })
})

describe('what an action changed', () => {
  it('a menu opened with its items, the button opened; the press by real input', async () => {
    await open(`<button aria-expanded="false" onclick="setTimeout(() => { this.setAttribute('aria-expanded','true'); document.body.insertAdjacentHTML('beforeend', '<div role=menu><div role=menuitem>Изменить</div><div role=menuitem>Удалить</div></div>') }, 150)">Ещё</button>`)
    await call('markPage', 'a')
    await page.getByRole('button', { name: 'Ещё' }).click()
    const c = await call<Record<string, unknown>>('changesSince', 'a', 300, 3000)
    expect(c.settled).toBe(true)
    expect(c.appeared).toEqual([expect.objectContaining({ kind: 'menu', items: ['Изменить', 'Удалить'] })])
    expect(c.toggled).toEqual([{ what: 'button «Ещё»', open: true }])
  })
  it('a titled dialog opened: said with a locator that finds it', async () => {
    await open(`<button onclick="const d = document.querySelector('dialog'); d.showModal()">Открыть</button><dialog class="dlg"><h2>Карточка</h2><p>${'Много слов. '.repeat(12)}</p><button>Отмена</button></dialog>`)
    await call('markPage', 'd')
    await page.getByRole('button', { name: 'Открыть' }).click()
    const c = await call<{ appeared: Array<{ kind: string; name: string; loc: string }> }>('changesSince', 'd', 200, 2000)
    expect(c.appeared).toEqual([expect.objectContaining({ kind: 'dialog', name: 'Карточка' })])
    expect(await call('targetOf', c.appeared[0].loc)).toMatchObject({ what: expect.stringContaining('dialog') })
  })
  it('a hint shown on hover; the browser’s own (title) said too', async () => {
    await open(`<span id="t" title="Полный текст" onmouseenter="document.body.insertAdjacentHTML('beforeend','<div role=tooltip>Скопировать ссылку</div>')">иконка</span>`)
    await call('markPage', 'h')
    await page.hover('#t')
    const c = await call<Record<string, unknown>>('changesSince', 'h', 200, 2000, `page.locator('#t')`)
    expect(c.appeared).toEqual([expect.objectContaining({ kind: 'tooltip', text: 'Скопировать ссылку' })])
    expect(c.hint).toBe('Полный текст (подсказка браузера, title)')
  })
  it('new text that came later (a load) is waited for and told; a busy sign keeps the wait', async () => {
    await open(`<div id="list" aria-busy="false"></div><button onclick="const l=document.getElementById('list'); l.setAttribute('aria-busy','true'); setTimeout(() => { l.innerHTML='<p>Найдено 3 записи</p>'; l.setAttribute('aria-busy','false') }, 600)">Искать</button>`)
    await call('markPage', 'l')
    await page.click('button')
    const c = await call<Record<string, unknown>>('changesSince', 'l', 200, 3000)
    expect(c.settled).toBe(true)
    expect(c.added).toEqual(['Найдено 3 записи'])
  })
  it('a big part drawn anew, several times over: told at once, each new piece once', async () => {
    await open('<main></main>')
    const ms = await page.evaluate(async () => {
      const agent = (window as any).__agent
      const draw = () => {
        const main = document.querySelector('main')!
        main.replaceChildren()
        for (let i = 0; i < 60; i++) {
          const card = document.createElement('div')
          main.append(card)
          for (let k = 0; k < 100; k++) card.appendChild(document.createElement('span')).append(`т${k} `)
        }
      }
      draw()
      agent.markPage('big')
      for (let i = 0; i < 3; i++) draw()
      const t = performance.now()
      const c = await agent.changesSince('big', 100, 500)
      return { spent: performance.now() - t, pieces: c.added.length, chars: c.addedChars }
    })
    expect(ms.pieces).toBe(3)
    expect(ms.chars).toBe(60 * 389)
    expect(ms.spent).toBeLessThan(1500)
  })
  it('waits for a text to come and for one to go', async () => {
    await open(`<p id="s">Загрузка…</p><script>setTimeout(() => { document.getElementById('s').textContent = 'Готово' }, 300)</script>`)
    expect(await call('waitFor', { text: 'готово', gone: false, maxMs: 3000 })).toMatchObject({ ok: true })
    expect(await call('waitFor', { text: 'Загрузка', gone: true, maxMs: 1000 })).toMatchObject({ ok: true })
    expect(await call('waitFor', { text: 'никогда', gone: false, maxMs: 300 })).toMatchObject({ ok: false })
  })
})

describe('page_scroll: the box that scrolls', () => {
  it('the page does not scroll — its pane does: scrolled to the end', async () => {
    await open(`<style>html,body{height:100%;margin:0;overflow:hidden}</style><div id="pane" role="region" aria-label="Лента" style="height:100%;overflow:auto"><div style="height:5000px">длинно</div></div>`)
    const s = await call<Record<string, unknown>>('scrollPage', undefined, 'bottom')
    expect(s).toMatchObject({ where: 'region «Лента»', atEnd: true, height: 5000 })
  })
})
