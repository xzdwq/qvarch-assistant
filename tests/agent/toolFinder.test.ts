import { describe, expect, it } from 'vitest'
import { moduleRules } from '../../src/main/mcpTools'
import { findTools, loadedText, toolBrief, toolsToLoad, type FoundTool } from '../../src/shared/agent/toolFinder'

const all: FoundTool[] = [
  { name: 'tools_find', areas: ['core'], atHand: true, description: 'Найти инструменты.' },
  { name: 'http_save', areas: ['http'], description: 'Создать запрос в разделе HTTP или изменить: поля.', inputSchema: { properties: { id: {}, url: {} }, required: ['url'] } },
  { name: 'http_run', areas: ['http'], description: 'Выполнить сохранённый запрос раздела HTTP.' },
  { name: 'term_run', areas: ['terminal'], description: 'Выполнить команду в терминале приложения.' },
  { name: 'work_take', areas: ['work'], description: 'Взять задачи в работу на день. Длинное продолжение.' },
]

/** What the areas are (in the app — their modules' words). */
const TITLES = { http: 'HTTP-запросы', terminal: 'терминалы', work: 'учёт времени' }

describe('finding tools', () => {
  it('a tool’s line is its description’s first sentence', () => {
    expect(toolBrief('Взять задачи в работу на день. Длинное продолжение.')).toBe('Взять задачи в работу на день.')
    expect(toolBrief('Создать запрос: поля')).toBe('Создать запрос')
  })
  it('no ask — the areas with how many tools; the ones always at hand not counted', () => {
    const t = findTools(all, {}, new Set(), TITLES)
    expect(t).toContain('- http (2)')
    expect(t).not.toContain('core')
  })
  it('by the task’s words (Russian endings vary), the best first', () => {
    const t = findTools(all, { query: 'создай запросы http' }, new Set(), TITLES)
    expect(t.split('\n')[0]).toContain('http_save')
    expect(findTools(all, { query: 'задачу в работу' }, new Set(['work_take']), TITLES)).toContain('work_take — Взять задачи в работу на день. (подключён)')
  })
  it('an area’s tools; an unknown area said', () => {
    expect(findTools(all, { area: 'terminal' }, new Set(), TITLES)).toContain('term_run')
    expect(() => findTools(all, { area: 'nope' }, new Set(), TITLES)).toThrow(/Нет области/)
  })
})

describe('loading tools', () => {
  it('by names: in full with parameters (the required starred) and the area’s rules; unknown names said', () => {
    const got = toolsToLoad(all, { names: ['http_save', 'nope'] })
    expect(got.tools.map((t) => t.name)).toEqual(['http_save'])
    const text = loadedText(got.tools, got.unknown, { rules: moduleRules() })
    expect(text).toContain('Параметры: id, url*.')
    expect(text).toContain('Нет таких: nope')
    expect(text).toContain('<rules>\n<area name="http">\n<r id="http.save">')
  })
  it('by area: its tools, each once', () => {
    expect(toolsToLoad(all, { names: ['http_run'], area: 'http' }).tools.map((t) => t.name)).toEqual(['http_run', 'http_save'])
  })
})
