import { describe, expect, it } from 'vitest'
import type { Bookmark, HistoryItem } from '../../src/shared/browser'
import { isSearchText } from '../../src/shared/browser'
import { frecency, rankSuggestions, urlKey, withTyped } from '../../src/shared/browser/urlSuggest'

const now = new Date(2026, 10, 28, 12, 0).getTime()
const day = 864e5
const item = (url: string, title: string, count: number, daysAgo: number, extra: Partial<HistoryItem> = {}): HistoryItem => ({ url, title, count, last: now - daysAgo * day, ...extra })
const urls = (list: Array<{ url: string }>) => list.map((x) => x.url)

describe('the address line suggestions', () => {
  const bookmarks: Bookmark[] = [
    { id: 'b1', title: 'Some-Localized template', url: 'https://code.test/some/Some-Localized-Template' },
    { id: 'f', title: 'Folder', children: [{ id: 'b2', title: 'Run it locally', url: 'https://blog.test/2017/run-locally/' }] },
  ]
  const history = [
    item('http://localhost:3000/settings', 'Settings', 12, 1),
    item('http://localhost:3000/sources', 'Sources', 8, 2),
    item('http://localhost:4444/ru/index', 'Old one', 30, 60),
    item('https://photos.test/local-album', 'Album', 40, 1),
  ]

  it("the typing as an address's start comes before a word inside an address or a title", () => {
    const got = urls(rankSuggestions('loca', bookmarks, history, now))
    const firstOther = got.findIndex((u) => !u.includes('localhost'))
    expect(got.slice(0, firstOther).every((u) => u.includes('localhost'))).toBe(true)
    expect(got.indexOf('https://code.test/some/Some-Localized-Template')).toBeGreaterThan(firstOther - 1)
  })
  it('the site itself comes up from its pages, the one used lately first', () => {
    const got = urls(rankSuggestions('loca', bookmarks, history, now))
    expect(got[0]).toBe('http://localhost:3000/')
    expect(got).toContain('http://localhost:4444/')
    expect(got.indexOf('http://localhost:3000/')).toBeLessThan(got.indexOf('http://localhost:4444/'))
  })
  it('an address typed by hand lately wins over one opened often long ago', () => {
    let h = [item('http://localhost:4444/', 'Many', 50, 40), item('http://localhost:5173/', 'Typed', 1, 0)]
    h = withTyped(h, 'http://localhost:5173', now)
    h = withTyped(h, 'http://localhost:5173', now)
    expect(urls(rankSuggestions('localhost', [], h, now))[0]).toBe('http://localhost:5173/')
  })
  it('a typing with a path: no site made up, the pages matched', () => {
    const got = urls(rankSuggestions('localhost:3000/se', [], history, now))
    expect(got).toEqual(['http://localhost:3000/settings'])
  })
  it('a page bookmarked and in the history — one suggestion, marked as a bookmark', () => {
    const got = rankSuggestions('album', [{ id: 'x', title: 'Album', url: 'https://photos.test/local-album' }], history, now)
    expect(got).toEqual([{ url: 'https://photos.test/local-album', title: 'Album', bookmark: true }])
  })
  it('every word must be found; several words — by the title too', () => {
    expect(urls(rankSuggestions('run locally', bookmarks, [], now))).toEqual(['https://blog.test/2017/run-locally/'])
    expect(rankSuggestions('nothing-like-it', bookmarks, history, now)).toEqual([])
  })
  it('nothing typed: the pages used most, at most the limit', () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`https://s${i}.test/`, `S${i}`, i, 1))
    const got = rankSuggestions('', [], many, now)
    expect(got.length).toBe(10)
    expect(got[0].url).toBe('https://s29.test/')
  })
  it('how much a page is used: lately and often weigh more', () => {
    expect(frecency(item('a', '', 5, 1), now)).toBeGreaterThan(frecency(item('a', '', 5, 40), now))
    expect(frecency(item('a', '', 10, 1), now)).toBeGreaterThan(frecency(item('a', '', 2, 1), now))
    expect(frecency(item('a', '', 1, 1, { typed: 1, typedAt: now }), now)).toBeGreaterThan(frecency(item('a', '', 4, 1), now))
  })
  it('a typed address: its page record counted, a new one made when none', () => {
    const h = withTyped([item('http://a.test/', 'A', 3, 1)], 'http://a.test', now)
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ typed: 1, typedAt: now, count: 3 })
    const fresh = withTyped([], 'http://b.test/x', now)
    expect(fresh[0]).toMatchObject({ url: 'http://b.test/x', count: 0, typed: 1 })
    expect(urlKey('http://a.test')).toBe('http://a.test/')
  })
  it('text the line would search for', () => {
    expect(isSearchText('how to sort')).toBe(true)
    expect(isSearchText('localhost:3000')).toBe(false)
    expect(isSearchText('site.test/path')).toBe(false)
  })
})
