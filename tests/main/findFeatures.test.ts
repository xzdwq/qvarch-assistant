import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AppGraph } from '../../src/main/things/appGraph'
import { VaultGraph } from '../../src/main/vault/vaultGraph'
import { FEATURE_GRAPH } from '../../src/renderer/src/app/search/features/appFeatures'
import { findText } from '../../src/shared/things/findText'
import type { FindAsk, Thing } from '../../src/shared/things/thing'
import { testDir } from '../testTemp'

const thing = (id: string, title: string): Thing => ({ id, title, words: '', at: 0, edges: [] })
let close: (() => void) | undefined
afterEach(() => close?.())

/** Three notes (two with a request, one of them with an emoji), a request of the HTTP section, a task. */
function app() {
  const data = testDir('findfeatures-')
  const texts: Record<string, string> = {
    'Работа/Экспорт.md': '```http\nGET https://example.com/export\n```\nготово 😀',
    'Личное/Вход.md': '```http\nGET https://example.com/login\n```',
    'Работа/План.md': 'просто текст',
  }
  const files = Object.keys(texts)
  const notes = new VaultGraph(data, { abs: (rel) => join(data, 'vault', rel), files: () => files })
  close = () => notes.close()
  for (const [f, t] of Object.entries(texts)) {
    mkdirSync(dirname(join(data, 'vault', f)), { recursive: true })
    writeFileSync(join(data, 'vault', f), t)
    notes.touched(f)
  }
  notes.things.putBatch('http', 'all', [thing('http:r1', 'Выгрузка'), thing('http:r2', 'Вход')])
  notes.things.putBatch('task', 'own', [thing('task:ABC-12', 'ABC-12 Экспорт')])
  const graph = new AppGraph({ index: () => notes.indexed(), files: () => files, flush: () => undefined, features: FEATURE_GRAPH })
  const find = (ask: string | Partial<FindAsk>) => graph.find(typeof ask === 'string' ? { query: ask } : { query: '', ...ask })
  return {
    graph,
    find,
    features: (ask: string | Partial<FindAsk>) => find(ask).features?.hits.map((h) => h.id) ?? [],
    things: (ask: string | Partial<FindAsk>) => find(ask).groups.flatMap((g) => g.hits.map((h) => h.id)).sort(),
  }
}

describe('what can be done, in the search', () => {
  const actions = (ask: string | Partial<FindAsk>) => app().find(ask).actions
  it('named by its words; before the functions only when named better', () => {
    expect(actions('Новая заметка')).toMatchObject({ first: true, hits: expect.arrayContaining([expect.objectContaining({ id: 'action:notebook.new', way: 'run' })]) })
    expect(actions('тема')).toMatchObject({ first: true })
    expect(actions('тема')!.hits[0].id).toBe('action:look.scheme')
    expect(actions('http')!.first).toBeUndefined()
    expect(actions('проверка')!.first).toBeUndefined()
    expect(actions('создать')!.hits.length).toBeGreaterThan(5)
    // (a component's word only: the note named so goes first)
    expect(actions('план')!.first).toBeUndefined()
  })
  it('a function alone is not told as an action, nor the other way round', () => {
    const r = app().find('http')
    expect(r.features!.hits.every((h) => h.way !== 'run')).toBe(true)
    expect(r.actions!.hits.every((h) => h.way === 'run')).toBe(true)
  })
  it('held to its owner — its actions, with no words', () => {
    expect(actions({ within: ['section:browser'] })!.hits.map((h) => h.id)).toContain('action:browser.open')
    expect(actions({ within: ['block:http'] })!.hits.map((h) => h.id)).toEqual(expect.arrayContaining(['action:noteWith.http']))
  })
  it('told to the AI with what it takes', () => {
    const text = findText(app().find('открыть адрес'))
    expect(text).toContain('Действия (выполнить — app_do)')
    expect(text).toMatch(/- action:browser\.open · Открыть адрес в браузере · .*url: адрес — адрес/)
    expect(findText(app().find('новый терминал'))).toContain('только человек')
  })
})

describe('the app’s functions in the search', () => {
  it('«http»: the section and the component, with how many notes have it; the notes themselves told', () => {
    const a = app()
    const r = a.find('http')
    expect(r.features!.hits.map((h) => h.id).slice(0, 2)).toEqual(['section:http', 'block:http'])
    expect(r.features!.hits.find((h) => h.id === 'block:http')).toMatchObject({ title: 'HTTP-запрос', uses: 2, way: 'notes' })
    expect(r.related?.ties.map((t) => t.hit.id).sort()).toEqual(['note:Личное/Вход.md', 'note:Работа/Экспорт.md'])
    expect(r.related?.ties[0].why).toBe('есть «HTTP-запрос»')
  })
  it('typed in the other layout — the same', () => {
    expect(app().features('реез').slice(0, 2)).toEqual(['section:http', 'block:http'])
  })
  it('a function no note has yet is not offered as «the notes having it»', () => {
    const a = app()
    expect(a.features('mermaid')).toEqual([])
    expect(a.features('эмодзи')).toEqual(['command:emoji'])
  })
  it('a thing named whole stands above functions named in part', () => {
    const r = app().find('план')
    expect(r.features?.hits.map((h) => h.id)).toContain('setting:tablet')
    expect(r.features?.below).toBe(true)
    expect(app().find('http').features?.below).toBeUndefined()
    // (a label alone: what is there, then the functions near it)
    expect(app().find({ within: ['block:http'] }).features?.below).toBe(true)
  })
  it('held to a function: what lives there, the notes having what it goes with; its own parts', () => {
    const a = app()
    expect(a.things({ within: ['section:http'] })).toEqual(['http:r1', 'http:r2', 'note:Личное/Вход.md', 'note:Работа/Экспорт.md'])
    expect(a.things({ within: ['section:http'], query: 'вход' })).toEqual(['http:r2', 'note:Личное/Вход.md'])
    expect(a.features({ within: ['section:http'], query: 'заголовки' })).toEqual(['httpPart:headers'])
    expect(a.features({ within: ['section:http'], query: 'терминал' })).toEqual([])
    expect(a.things({ within: ['block:http', 'kind:note'], query: 'экспорт' })).toEqual(['note:Работа/Экспорт.md'])
    expect(a.things({ within: ['block:http', 'kind:task'] })).toEqual([])
    expect(a.things({ within: ['section:http', 'kind:http'] })).toEqual(['http:r1', 'http:r2'])
  })
  it('held to a section: what lives in its parts, and what they do, too', () => {
    const a = app()
    expect(a.things({ within: ['section:work'] })).toContain('task:ABC-12')
    expect(a.find({ within: ['section:work'], query: 'синхронизация' }).actions?.hits.map((h) => h.id).sort()).toEqual(['action:calendar.sync', 'action:jira.sync'])
    expect(a.find({ within: ['section:settings'], query: 'тема' }).actions?.hits.map((h) => h.id)).toContain('action:look.scheme')
    expect(a.find({ within: ['section:http'], query: 'тема' }).actions).toBeUndefined()
  })
  it('held to a note: the components it has', () => {
    const a = app()
    expect(a.features({ within: ['note:Работа/Экспорт.md'] }).sort()).toEqual(['block:http', 'command:emoji', 'section:notebook'])
    expect(a.features({ within: ['kind:note'], query: 'http' })).toEqual([])
  })
  it('a kind of things is found by its name, held to it by its id', () => {
    const a = app()
    expect(a.features('задачи')).toContain('kind:task')
    expect(a.things({ within: ['kind:task'] })).toEqual(['task:ABC-12'])
  })
  it('an agent held to its folders has the functions, and counts only its notes', () => {
    const a = app()
    const r = a.find({ query: 'http', folders: ['Работа'] })
    expect(r.features!.hits.find((h) => h.id === 'block:http')?.uses).toBe(1)
    expect(JSON.stringify(r)).not.toContain('Личное')
    expect(a.things({ within: ['section:http'], folders: ['Работа'] })).toEqual(['note:Работа/Экспорт.md'])
  })
  it('what is still there of what was remembered', () => {
    const known = app().graph.known(['note:Работа/План.md', 'note:Нет.md', 'section:http', 'section:none', 'task:ABC-12', 'мусор'])
    expect(known.things.map((h) => h.id)).toEqual(['note:Работа/План.md', 'task:ABC-12'])
    expect(known.features.map((h) => h.id)).toEqual(['section:http'])
  })
  it('told to the AI with their ids', () => {
    const text = findText(app().find('http'))
    expect(text).toMatch(/^Функции приложения(?: \(ещё \d+\))?:\n- section:http · HTTP · /)
    expect(text).toContain('- block:http · HTTP-запрос')
    expect(text).toContain('заметок: 2')
  })
})
