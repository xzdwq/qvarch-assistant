import { describe, expect, it } from 'vitest'
import { htmlMd, withKeptImages, type HtmlNode } from '../../src/shared/web/htmlMd'

/** An element: `h('a', { href }, 'text')`. */
const h = (tag: string, a: Record<string, string> | HtmlNode = {}, ...kids: HtmlNode[]): HtmlNode => (typeof a === 'string' || 'tag' in a ? { tag, attrs: {}, kids: [a as HtmlNode, ...kids] } : { tag, attrs: a as Record<string, string>, kids })
const md = (...nodes: HtmlNode[]) => htmlMd(nodes, 'https://site.test/wiki/page').md

describe('htmlMd: a site’s page as Markdown', () => {
  it('headings, paragraphs, marks; loose white space gone', () => {
    expect(md(h('h2', '  Итоги \n дня '), h('p', 'Это ', h('strong', 'важно '), 'и ', h('em', 'срочно'), h('br'), 'дальше'), '\n  ', h('div', h('p', 'раз'), h('p', 'два')))).toBe('## Итоги дня\n\nЭто **важно** и *срочно*  \nдальше\n\nраз\n\nдва')
  })
  it('a text’s own signs stay text', () => {
    expect(md(h('p', '# не заголовок')), 'heading').toBe('\\# не заголовок')
    expect(md(h('p', 'a*b [c] snake_case <tag>'))).toBe('a\\*b \\[c\\] snake_case \\<tag>')
    expect(md(h('p', '1. не список'))).toBe('1\\. не список')
  })
  it('lists in lists', () => {
    const list = h('ul', h('li', 'раз', h('ol', { start: '3' }, h('li', h('p', 'три')), h('li', 'четыре'))), h('li', h('p', 'два'), h('p', 'ещё')))
    expect(md(list)).toBe('- раз\n  3. три\n  4. четыре\n- два\n\n  ещё')
  })
  it('code: a block with its language, signs as they are; its own ``` does not break it', () => {
    expect(md(h('pre', h('code', { class: 'hljs language-ts' }, 'const a = 1\n  // *x*\n')))).toBe('```ts\nconst a = 1\n  // *x*\n```')
    expect(md(h('pre', 'a', h('br'), '```\nb'))).toBe('````\na\n```\nb\n````')
    expect(md(h('p', h('code', 'a`b')))).toBe('``a`b``')
  })
  it('a table: joined cells filled, a cell’s | and lines kept inside', () => {
    const t = h('table', h('tbody', h('tr', h('th', { colspan: '2' }, 'A'), h('th', 'B')), h('tr', h('td', { rowspan: '2' }, 'x|y'), h('td', h('p', 'раз'), h('p', 'два')), h('td', h('ul', h('li', 'п')))), h('tr', h('td', '1'))))
    expect(md(t)).toBe('| A |  | B |\n| --- | --- | --- |\n| x\\|y | раз<br>два | - п |\n|  | 1 |  |')
  })
  it('a huge span does not make a huge table', () => {
    expect(md(h('table', h('tr', h('td', { colspan: '99999999' }, 'a')))).length).toBeLessThan(2000)
  })
  it('addresses made whole; a dangerous one left as text', () => {
    expect(md(h('p', h('a', { href: '../x (1)' }, 'док'), ' ', h('a', { href: 'javascript:alert(1)' }, 'тык')))).toBe('[док](https://site.test/x%20%281%29) тык')
  })
  it('pictures: listed once each, as written in the text', () => {
    const r = htmlMd([h('p', h('img', { src: '/a.png', alt: 'Схема [1]' }), h('img', { src: '/a.png' }), h('img', { 'data-src': 'b.png' }))], 'https://site.test/wiki/page')
    expect(r.images).toEqual(['https://site.test/a.png', 'https://site.test/wiki/b.png'])
    expect(r.md).toBe('![Схема 1](https://site.test/a.png)![](https://site.test/a.png)![](https://site.test/wiki/b.png)')
  })
  it('a picture inside a link, a mark or a heading stands on its own', () => {
    const kept = (...n: HtmlNode[]) => {
      const r = htmlMd(n, 'https://site.test/wiki/page')
      return withKeptImages(r.md, new Map(r.images.map((u, i) => [u, `.images/${i}.png`])))
    }
    expect(kept(h('p', h('a', { href: '/big' }, h('img', { src: '/s.png', alt: 'Схема' }))))).toBe('![[.images/0.png]]\n\n[Схема](https://site.test/big)')
    expect(kept(h('p', h('a', { href: '/big.png' }, h('img', { src: '/s.png' }))))).toBe('![[.images/0.png]]')
    expect(kept(h('p', h('strong', h('img', { src: '/s.png' }))))).toBe('![[.images/0.png]]')
    expect(kept(h('p', h('strong', 'Важно ', h('img', { src: '/s.png' })), ' дальше'))).toBe('**Важно**\n\n![[.images/0.png]]\n\nдальше')
    expect(kept(h('h2', h('img', { src: '/s.png' }), ' Итоги'))).toBe('## Итоги\n\n![[.images/0.png]]')
  })
  it('a table’s pictures stay the site’s: not asked for', () => {
    expect(htmlMd([h('table', h('tr', h('td', h('img', { src: '/a.png' }))))], 'https://site.test/').images).toEqual([])
  })
  it('a picture not loaded yet — its real address; a table’s caption; lines of code in blocks', () => {
    expect(md(h('img', { src: 'data:image/gif;base64,R0', 'data-src': '/real.png' }))).toBe('![](https://site.test/real.png)')
    expect(md(h('table', h('caption', 'Сроки'), h('tr', h('td', 'a'))))).toBe('**Сроки**\n\n| a |\n| --- |')
    expect(md(h('pre', h('div', 'раз'), h('div', 'два')))).toBe('```\nраз\nдва\n```')
  })
  it('a language the notebook would run is named another way', () => {
    expect(htmlMd([h('pre', { 'data-language': 'http' }, 'DELETE https://x.test/1')], 'https://site.test/', (l) => (l === 'http' ? 'text' : l)).md).toBe('```text\nDELETE https://x.test/1\n```')
  })
  it('what is not text of the page is left out', () => {
    expect(md(h('script', 'x()'), h('style', 'a{}'), h('button', 'Правка'), h('p', { hidden: '' }, 'скрыто'), h('p', { style: 'display: none' }, 'скрыто'), h('p', 'видно'))).toBe('видно')
  })
  it('quotes, a rule, an unknown element gives what is in it', () => {
    expect(md(h('blockquote', h('p', 'раз'), h('p', 'два')), h('hr'), h('x-panel', h('p', 'внутри')))).toBe('> раз\n>\n> два\n\n---\n\nвнутри')
  })
})
