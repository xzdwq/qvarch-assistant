import { describe, expect, it } from 'vitest'
import { appContextText, sameContext, sectionNow, shows, type AppContextSnapshot } from '../../src/shared/agent/appContext'
import { sectionBrief } from '../../src/shared/agent/spec/areas'
import { sectionsSaid } from '../../src/renderer/src/app/sectionModules'
import { BENCH_TOOLS } from '../../src/renderer/src/app/tools/benchTools'

/** A section on screen, as the window says it (its name, what is open there — its module's words). */
const browser: AppContextSnapshot = { section: 'browser', label: 'Браузер', open: 'вкладка t1: «Пример» https://example.com/a' }
const note: AppContextSnapshot = { section: 'notebook', label: 'Блокнот', open: 'открыта заметка «Тест» (p/Тест.md)' }

describe('agent: the app context', () => {
  it('says the section and what is open there', () => {
    const t = appContextText(browser)
    expect(t.startsWith('<app-context>')).toBe(true)
    expect(t.endsWith('</app-context>')).toBe(true)
    expect(t).toContain('«Браузер»: вкладка t1')
    expect(appContextText({ section: 'terminal', label: 'Терминал' })).toBe('<app-context>Пользователь сейчас в разделе «Терминал».</app-context>')
  })
  it('keeps the whole within its size', () => {
    const t = appContextText({ ...note, open: 'я'.repeat(2000) })
    expect(t).toContain('…')
    expect(t.length).toBeLessThanOrEqual(900)
  })
  it('says both areas of a split window and the one worked in', () => {
    const s: AppContextSnapshot = { ...browser, split: note, at: 'split' }
    const t = appContextText(s)
    expect(t).toContain('разделено')
    expect(t).toContain('https://example.com/a')
    expect(t).toContain('p/Тест.md')
    expect(t).toContain('работает в разделе «Блокнот»')
    expect(appContextText({ ...s, at: undefined })).toContain('работает в разделе «Браузер»')
    expect(shows(s, 'notebook')).toBe(true)
    expect(shows(s, 'http')).toBe(false)
    expect(sameContext(s, { ...s, at: undefined })).toBe(false)
  })
  it('tells a changed context from the same one', () => {
    expect(sameContext(browser, { ...browser })).toBe(true)
    expect(sameContext(browser, { ...browser, open: 'вкладка t2' })).toBe(false)
    expect(sameContext(undefined, browser)).toBe(false)
  })
  it('has a line about every section (as its module says); the section worked in is the split’s when the person is there', () => {
    for (const s of sectionsSaid()) expect(sectionBrief(s).length, s.id).toBeGreaterThan(5)
    // («Инструменты»: its tools by their names, from their modules)
    const tools = sectionsSaid().find((s) => s.id === 'tools')!
    for (const t of BENCH_TOOLS) expect(sectionBrief(tools)).toContain(t.label)
    expect(sectionNow({ ...browser, split: { section: 'work', label: 'Моя работа' }, at: 'split' })).toBe('work')
    expect(sectionNow({ ...browser, split: { section: 'work', label: 'Моя работа' } })).toBe('browser')
  })
})
