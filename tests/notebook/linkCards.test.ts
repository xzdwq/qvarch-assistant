import { describe, expect, it } from 'vitest'
import { absoluteUrl, decodeEntities, linkCardOf, previewOfHtml } from '../../src/shared/notebook/linkCards'

describe('a link alone on its line is a card', () => {
  it('a bare address, in <…>, as [text](address); spaces around it do not matter', () => {
    expect(linkCardOf('https://example.test/a?b=1')).toEqual({ kind: 'web', url: 'https://example.test/a?b=1' })
    expect(linkCardOf('  <http://intra.test/x>  ')).toEqual({ kind: 'web', url: 'http://intra.test/x' })
    expect(linkCardOf('[Документация](https://docs.test/p)')).toEqual({ kind: 'web', url: 'https://docs.test/p' })
  })
  it('a Jira task’s address — its key (a query or a hash after it too)', () => {
    expect(linkCardOf('https://team.atlassian.test/browse/ABC-123')).toEqual({ kind: 'jira', url: 'https://team.atlassian.test/browse/ABC-123', key: 'ABC-123' })
    expect(linkCardOf('https://jira.test/browse/QA_2-7?focusedCommentId=1#c')).toMatchObject({ kind: 'jira', key: 'QA_2-7' })
    expect(linkCardOf('https://jira.test/browse/abc-1')).toMatchObject({ kind: 'web' })
  })
  it('a link inside text, a list item, other schemes — not a card', () => {
    expect(linkCardOf('см. https://example.test')).toBeUndefined()
    expect(linkCardOf('- https://example.test')).toBeUndefined()
    expect(linkCardOf('ftp://example.test')).toBeUndefined()
    expect(linkCardOf('[a](qvarch://jira/ABC-1)')).toBeUndefined()
    expect(linkCardOf('')).toBeUndefined()
  })
})

describe('a page’s card from its HTML', () => {
  const html = `<!doctype html><html><head>
    <title>Plain &amp; title</title>
    <meta name="description" content="The page's own words">
    <meta property="og:title" content='OG &quot;title&quot;'>
    <meta property="og:site_name" content="Site">
    <link rel="shortcut icon" href="/static/i.png">
  </head><body><meta property="og:title" content="in body — not taken"></body></html>`
  it('Open Graph first, entities undone, the icon made whole', () => {
    expect(previewOfHtml(html, 'https://a.test/p/q')).toEqual({ url: 'https://a.test/p/q', title: 'OG "title"', description: "The page's own words", site: 'Site', iconUrl: 'https://a.test/static/i.png' })
  })
  it('no tags — the host is the title and the site, the icon at /favicon.ico', () => {
    expect(previewOfHtml('', 'https://b.test/x')).toEqual({ url: 'https://b.test/x', title: 'b.test', site: 'b.test', iconUrl: 'https://b.test/favicon.ico' })
  })
  it('a long description is cut', () => {
    const p = previewOfHtml(`<meta name="description" content="${'x'.repeat(500)}">`, 'https://c.test/')
    expect(p.description!.length).toBe(300)
    expect(p.description!.endsWith('…')).toBe(true)
  })
  it('entities and addresses', () => {
    expect(decodeEntities('&lt;a&gt; &#1055; &#x41; &unknown;')).toBe('<a> П A &unknown;')
    expect(absoluteUrl('//cdn.test/i.ico', 'https://a.test/')).toBe('https://cdn.test/i.ico')
    expect(absoluteUrl('data:image/png;base64,AA', 'https://a.test/')).toBeUndefined()
  })
})
