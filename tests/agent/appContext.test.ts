import { describe, expect, it } from 'vitest'
import { appContextText, sameContext, SECTION_BRIEF, shownArea, type AppContextSnapshot } from '../../src/shared/agent/appContext'
import { APP_SECTIONS } from '../../src/shared/appSections'

describe('agent: the app context', () => {
  it('says the section and what is open there', () => {
    const t = appContextText({ section: 'browser', tab: { id: 't1', url: 'https://example.com/a', title: 'Пример' } })
    expect(t.startsWith('<app-context>')).toBe(true)
    expect(t.endsWith('</app-context>')).toBe(true)
    expect(t).toContain('Браузер')
    expect(t).toContain('https://example.com/a')
    expect(t).toContain('t1')
    expect(appContextText({ section: 'work', day: '2026-12-19' })).toContain('2026-12-19')
    expect(appContextText({ section: 'notebook', note: { path: 'a/b.md', title: 'b' } })).toContain('a/b.md')
  })
  it('cuts a long selection and keeps the whole within its size', () => {
    const t = appContextText({ section: 'notebook', note: { path: 'a.md', title: 'a', selection: 'я'.repeat(2000) } })
    expect(t).toContain('…')
    expect(t.length).toBeLessThanOrEqual(900)
  })
  it('says both areas of a split window and the one worked in', () => {
    const s: AppContextSnapshot = { section: 'browser', tab: { id: 't1', url: 'https://example.com', title: 'Сайт' }, split: { section: 'notebook', note: { path: 'p/Тест.md', title: 'Тест' } }, at: 'split' }
    const t = appContextText(s)
    expect(t).toContain('разделено')
    expect(t).toContain('https://example.com')
    expect(t).toContain('p/Тест.md')
    expect(t).toContain('работает в разделе «Блокнот»')
    expect(appContextText({ ...s, at: undefined })).toContain('работает в разделе «Браузер»')
    expect(shownArea(s, 'notebook')?.note?.path).toBe('p/Тест.md')
    expect(shownArea(s, 'http')).toBeUndefined()
    expect(sameContext(s, { ...s, at: undefined })).toBe(false)
  })
  it('tells a changed context from the same one', () => {
    const a: AppContextSnapshot = { section: 'browser', tab: { id: 't1', url: 'u1', title: 'x' } }
    expect(sameContext(a, { section: 'browser', tab: { id: 't1', url: 'u1', title: 'x' } })).toBe(true)
    expect(sameContext(a, { section: 'browser', tab: { id: 't2', url: 'u1', title: 'x' } })).toBe(false)
    expect(sameContext(a, { section: 'work', day: '2026-12-19' })).toBe(false)
    expect(sameContext(undefined, a)).toBe(false)
  })
  it('has a line about every section', () => {
    for (const s of APP_SECTIONS) expect(SECTION_BRIEF[s].length).toBeGreaterThan(10)
  })
})
