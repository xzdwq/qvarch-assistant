import { describe, expect, it } from 'vitest'
import { extensionFromHook, extensionsFor, mergeExtension, newExtension, runsBackground, sitesMatch } from '../../src/shared/extensions/model'
import { barControls, controlView, mergeControlSpec, tabControls, type ExtControl } from '../../src/shared/extensions/controls'

describe('extensions: the model', () => {
  it('a hook of old becomes an extension with its id, site, code and search', () => {
    const x = extensionFromHook({ id: 'h1', name: 'Хук', site: ' app.example.com ', on: false, css: 'a{}', js: 'x()', search: { on: true, query: 'q', regex: false, types: ['fetch'], maxMb: 5 } })
    expect(x).toMatchObject({ id: 'h1', name: 'Хук', on: false, sites: ['app.example.com'], css: 'a{}', js: 'x()', background: '', strict: false, places: {} })
    expect(x.search.query).toBe('q')
  })
  it('a saved patch is checked: sites trimmed and once, places only known ones, the size limit kept', () => {
    const base = newExtension('e', '')
    const x = mergeExtension(base, { sites: [' a.com', 'a.com', '', 'b.com'], places: { ok: 'tab', bad: 'nowhere' as never }, search: { ...base.search, maxMb: 9999 }, id: 'other' })
    expect(x.id).toBe('e')
    expect(x.sites).toEqual(['a.com', 'b.com'])
    expect(x.places).toEqual({ ok: 'tab' })
    expect(x.search.maxMb).toBe(200)
  })
  it('`*` is every web page; other patterns as a hook matched them', () => {
    expect(sitesMatch(['*'], 'https://any.site/x')).toBe(true)
    expect(sitesMatch(['*'], 'file:///c:/x')).toBe(false)
    expect(sitesMatch(['*.example.com'], 'https://app.example.com/')).toBe(true)
    expect(sitesMatch([], 'https://app.example.com/')).toBe(false)
  })
  it('a page gets the extensions on of its sites; a background runs when on and with code', () => {
    const a = { ...newExtension('a', 'a.com'), background: ' ' }
    const b = { ...newExtension('b', 'a.com'), on: false, background: 'x' }
    const c = { ...newExtension('c', 'c.com'), background: 'run()' }
    expect(extensionsFor([a, b, c], 'https://a.com/').map((x) => x.id)).toEqual(['a'])
    expect([a, b, c].filter(runsBackground).map((x) => x.id)).toEqual(['c'])
  })
})

describe('extensions: buttons', () => {
  const x = { ...newExtension('x', 'music.site'), places: { next: 'bar' as const } }
  const y = newExtension('y', 'other.site')
  it("a script's word changes only what it names, every field checked", () => {
    const s = mergeControlSpec({ text: 'a', icon: 'play', place: 'tab' }, { text: 7, place: 'nowhere', active: 1 })
    expect(s).toEqual({ text: '7', icon: 'play', title: undefined, place: 'tab', active: true, order: undefined })
  })
  it("the person's place wins over the script's; none given — the bar", () => {
    expect(controlView(x, 'next', { place: 'tab' }).place).toBe('bar')
    expect(controlView(x, 'play', { place: 'tab' }).place).toBe('tab')
    expect(controlView(y, 'z', {}).place).toBe('bar')
  })
  it('the bar: its buttons by extension, then their order; a tab: its page’s and the background’s of its sites', () => {
    const list: ExtControl[] = [
      controlView(y, 'b1', { order: 0 }),
      controlView(x, 'next', { order: 2 }),
      controlView(x, 'prev', { order: 1 }),
      controlView(x, 'play', { place: 'tab' }, 't1'),
      controlView(x, 'like', { place: 'tab' }),
      controlView(y, 'hidden', { place: 'tab' }),
    ]
    expect(barControls(list, [x, y]).map((c) => c.id)).toEqual(['prev', 'next', 'b1'])
    expect(tabControls(list, [x, y], 't1', 'https://music.site/').map((c) => c.id)).toEqual(['play', 'like'])
    expect(tabControls(list, [x, y], 't2', 'https://music.site/').map((c) => c.id)).toEqual(['like'])
    expect(tabControls(list, [x, y], 't2', 'https://other.site/').map((c) => c.id)).toEqual(['hidden'])
  })
})

describe('extensions: the site kept in the background, folding, a value turned by the wheel', () => {
  it('the site kept open: an http(s) address only, trimmed; anything else — none', () => {
    const base = newExtension('e', '')
    expect(base.keepOpen).toBe('')
    expect(base.folded).toBe(false)
    expect(mergeExtension(base, { keepOpen: ' https://music.example.com/ ' }).keepOpen).toBe('https://music.example.com/')
    expect(mergeExtension(base, { keepOpen: 'javascript:alert(1)' }).keepOpen).toBe('')
    expect(mergeExtension(base, { keepOpen: 'file:///c:/x' }).keepOpen).toBe('')
    expect(mergeExtension(base, { folded: 1 as never }).folded).toBe(true)
  })
  it('keepsPage: on, with an address', async () => {
    const { keepsPage } = await import('../../src/shared/extensions/model')
    const x = mergeExtension(newExtension('e', ''), { keepOpen: 'https://a.com/' })
    expect(keepsPage(x)).toBe(true)
    expect(keepsPage({ ...x, on: false })).toBe(false)
    expect(keepsPage(newExtension('e', ''))).toBe(false)
  })
  it('a button with a value: kept within 0–100, its step 1–50 (default 5); none — a plain button', () => {
    const s = mergeControlSpec({}, { value: 140, step: 0 })
    expect(s.value).toBe(100)
    const v = controlView(newExtension('e', ''), 'vol', mergeControlSpec({}, { value: -3, step: 80 }))
    expect(v.value).toBe(0)
    expect(v.step).toBe(50)
    expect(controlView(newExtension('e', ''), 'vol', mergeControlSpec({}, { value: 30 })).step).toBe(5)
    expect(controlView(newExtension('e', ''), 'play', mergeControlSpec({}, { icon: 'play' })).value).toBeUndefined()
  })
  it('the wheel: up — a step more, down — a step less, never past the ends', async () => {
    const { wheelValue } = await import('../../src/shared/extensions/controls')
    expect(wheelValue(50, 5, -100)).toBe(55)
    expect(wheelValue(50, 5, 100)).toBe(45)
    expect(wheelValue(98, 5, -1)).toBe(100)
    expect(wheelValue(2, 5, 1)).toBe(0)
  })
  it("a hidden page's tab buttons stand on the bar (its tab is not shown)", () => {
    const x = newExtension('e', '')
    expect(controlView(x, 'p', { place: 'tab' }, 't1', true).place).toBe('bar')
    expect(controlView(x, 'p', { place: 'tab' }, 't1', false).place).toBe('tab')
    expect(controlView({ ...x, places: { p: 'hidden' } }, 'p', { place: 'tab' }, 't1', true).place).toBe('hidden')
  })
})

describe('extensions: a page button of the site open twice', () => {
  it('stands on the bar once — from the page ranked first (the kept one, then the playing one)', async () => {
    const { oneOnBar } = await import('../../src/shared/extensions/controls')
    const x = newExtension('e', '')
    const a = controlView(x, 'play', { place: 'bar' }, 't1')
    const b = controlView(x, 'play', { place: 'bar' }, 't2')
    const bg = controlView(x, 'play', { place: 'bar' })
    const rank = (t?: string) => (t === 't2' ? 0 : 1)
    expect(oneOnBar([a, b], rank)).toEqual([b])
    expect(oneOnBar([a, b, bg], rank)).toEqual([b, bg])
    const onTab = controlView(x, 'play', { place: 'tab' }, 't1')
    expect(oneOnBar([onTab, controlView(x, 'play', { place: 'tab' }, 't2')], rank)).toHaveLength(2)
  })
})
