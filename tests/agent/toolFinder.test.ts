import { describe, expect, it } from 'vitest'
import { findTools, loadedText, toolBrief, toolsToLoad, type FoundTool } from '../../src/shared/agent/toolFinder'

const all: FoundTool[] = [
  { name: 'tools_find', areas: ['core'], description: 'Найти инструменты.' },
  { name: 'http_save', areas: ['http'], description: 'Создать запрос в разделе HTTP или изменить: поля.', inputSchema: { properties: { id: {}, url: {} }, required: ['url'] } },
  { name: 'http_run', areas: ['http'], description: 'Выполнить сохранённый запрос раздела HTTP.' },
  { name: 'term_run', areas: ['terminal'], description: 'Выполнить команду в терминале приложения.' },
  { name: 'work_take', areas: ['work'], description: 'Взять задачи в работу на день. Длинное продолжение.' },
]

describe('finding tools', () => {
  it('a tool’s line is its description’s first sentence', () => {
    expect(toolBrief('Взять задачи в работу на день. Длинное продолжение.')).toBe('Взять задачи в работу на день.')
    expect(toolBrief('Создать запрос: поля')).toBe('Создать запрос')
  })
  it('no ask — the areas with how many tools; the ones always at hand not counted', () => {
    const t = findTools(all, {}, new Set())
    expect(t).toContain('- http (2)')
    expect(t).not.toContain('core')
  })
  it('by the task’s words (Russian endings vary), the best first', () => {
    const t = findTools(all, { query: 'создай запросы http' }, new Set())
    expect(t.split('\n')[0]).toContain('http_save')
    expect(findTools(all, { query: 'задачу в работу' }, new Set(['work_take']))).toContain('work_take — Взять задачи в работу на день. (подключён)')
  })
  it('an area’s tools; an unknown area said', () => {
    expect(findTools(all, { area: 'terminal' }, new Set())).toContain('term_run')
    expect(() => findTools(all, { area: 'nope' }, new Set())).toThrow(/Нет области/)
  })
})

describe('loading tools', () => {
  it('by names: in full with parameters (the required starred) and the area’s rules; unknown names said', () => {
    const got = toolsToLoad(all, { names: ['http_save', 'nope'] })
    expect(got.tools.map((t) => t.name)).toEqual(['http_save'])
    const text = loadedText(got.tools, got.unknown)
    expect(text).toContain('Параметры: id, url*.')
    expect(text).toContain('Нет таких: nope')
    expect(text).toContain('Правила:')
  })
  it('by area: its tools, each once', () => {
    expect(toolsToLoad(all, { names: ['http_run'], area: 'http' }).tools.map((t) => t.name)).toEqual(['http_run', 'http_save'])
  })
})
