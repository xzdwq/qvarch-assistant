import { describe, expect, it } from 'vitest'
import { keptPlan } from '../../src/shared/extensions/keptPages'
import { mergeExtension, newExtension } from '../../src/shared/extensions/model'

const ext = (id: string, keepOpen: string, on = true) => mergeExtension(newExtension(id, ''), { keepOpen, on })

describe('keptPlan', () => {
  it('an extension keeping a site with no page yet — its page opened', () => {
    expect(keptPlan([ext('a', 'https://a.com/')], [], new Map())).toEqual({ open: [{ extId: 'a', url: 'https://a.com/' }], adopt: [], close: [], release: [], go: [] })
  })
  it('its page there already — nothing (the page is not loaded again)', () => {
    const plan = keptPlan([ext('a', 'https://a.com/')], [{ id: 't1', keptBy: 'a', hidden: true }], new Map([['a', 'https://a.com/']]))
    expect(plan).toEqual({ open: [], adopt: [], close: [], release: [], go: [] })
  })
  it('its address changed — the page goes there', () => {
    const plan = keptPlan([ext('a', 'https://a.com/new')], [{ id: 't1', keptBy: 'a', hidden: true }], new Map([['a', 'https://a.com/']]))
    expect(plan.go).toEqual([{ id: 't1', url: 'https://a.com/new' }])
  })
  it('turned off or its address taken away: a hidden page closed, one shown as a tab stays a plain tab', () => {
    const tabs = [
      { id: 't1', keptBy: 'a', hidden: true },
      { id: 't2', keptBy: 'b', hidden: false },
    ]
    const plan = keptPlan([ext('a', 'https://a.com/', false), ext('b', '')], tabs, new Map())
    expect(plan.close).toEqual(['t1'])
    expect(plan.release).toEqual(['t2'])
    expect(plan.open).toEqual([])
  })
  it('an extension removed — the same as turned off', () => {
    expect(keptPlan([], [{ id: 't1', keptBy: 'gone', hidden: true }], new Map()).close).toEqual(['t1'])
  })
  it('plain tabs are not touched', () => {
    expect(keptPlan([], [{ id: 't1' }], new Map())).toEqual({ open: [], adopt: [], close: [], release: [], go: [] })
  })
})

describe('keptPlan: the site already open as a plain tab', () => {
  it('is taken as the kept page (no second copy of the site), the tab stays where it is', () => {
    const plan = keptPlan([ext('a', 'https://music.example.com/')], [{ id: 't1', url: 'https://music.example.com/album/1' }], new Map())
    expect(plan.adopt).toEqual([{ id: 't1', extId: 'a', url: 'https://music.example.com/' }])
    expect(plan.open).toEqual([])
  })
  it('another site, or a tab kept by another extension — not taken', () => {
    const plan = keptPlan([ext('a', 'https://music.example.com/')], [{ id: 't1', url: 'https://other.example.com/' }, { id: 't2', url: 'https://music.example.com/', keptBy: 'b', hidden: false }], new Map())
    expect(plan.adopt).toEqual([])
    expect(plan.open).toEqual([{ extId: 'a', url: 'https://music.example.com/' }])
  })
})

describe('keptTabFor: an address opened while the site waits in the background', async () => {
  const { keptTabFor } = await import('../../src/shared/extensions/keptPages')
  it('the same site — its hidden page (shown instead of a second copy)', () => {
    expect(keptTabFor('https://music.example.com/x', [{ id: 't1', keptBy: 'a', hidden: true, url: 'https://music.example.com/' }])).toBe('t1')
  })
  it('a shown one, another site, a blank address — none', () => {
    expect(keptTabFor('https://music.example.com/', [{ id: 't1', keptBy: 'a', hidden: false, url: 'https://music.example.com/' }])).toBeUndefined()
    expect(keptTabFor('https://other.example.com/', [{ id: 't1', keptBy: 'a', hidden: true, url: 'https://music.example.com/' }])).toBeUndefined()
    expect(keptTabFor('about:blank', [{ id: 't1', keptBy: 'a', hidden: true, url: 'https://music.example.com/' }])).toBeUndefined()
  })
})
