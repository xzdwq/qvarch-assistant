import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AppGraph } from '../../src/main/things/appGraph'
import { VaultGraph } from '../../src/main/vault/vaultGraph'
import type { FindAsk, Thing } from '../../src/shared/things/thing'
import type { GraphEdge } from '../../src/shared/notebook/graph'
import { testDir } from '../testTemp'

const edge = (kind: GraphEdge['kind'], name: string): GraphEdge => ({ type: 'mentions', kind, name, label: name, line: 0 })
const thing = (id: string, title: string, edges: GraphEdge[] = [], more: Partial<Thing> = {}): Thing => ({ id, title, words: '', at: 0, edges, ...more })

/** A notebook on disk and the app's things over one index, as the app has them. */
function app() {
  const data = testDir('appgraph-')
  const root = join(data, 'vault')
  const files = new Set<string>()
  const notes = new VaultGraph(data, { abs: (rel) => join(root, rel), files: () => [...files] })
  let waiting: Array<() => void> = []
  const graph = new AppGraph({
    index: () => notes.indexed(),
    files: () => [...files],
    flush: () => {
      for (const w of waiting.splice(0)) w()
    },
  })
  const write = (rel: string, text: string) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true })
    writeFileSync(join(root, rel), text)
    files.add(rel)
    notes.touched(rel)
  }
  const move = (from: string, to: string) => {
    mkdirSync(dirname(join(root, to)), { recursive: true })
    renameSync(join(root, from), join(root, to))
    files.delete(from)
    files.add(to)
    notes.moved(from, to)
  }
  const remove = (rel: string) => {
    rmSync(join(root, rel))
    files.delete(rel)
    notes.removed(rel)
  }
  const put = (kind: string, ...things: Thing[]) => waiting.push(() => notes.things.putBatch(kind, 'all', things))
  /** What a search finds: `kind: id, id`, group by group. */
  const found = (ask: Partial<FindAsk> | string) => graph.find(typeof ask === 'string' ? { query: ask } : { query: '', ...ask }).groups.map((g) => `${g.kind}: ${g.hits.map((h) => h.id.slice(g.kind.length + 1)).join(', ')}`)
  return { graph, notes, write, move, remove, put, found, close: () => notes.close() }
}

/** A task, a note about it with a request, the request in the section, a time block; and what has nothing to do with it. */
function work() {
  const a = app()
  a.put('task', thing('task:ABC-12', 'ABC-12 Экспорт отчёта'), thing('task:ABC-120', 'ABC-120 Другое'))
  a.put('entry', thing('entry:2026-12-08/e1', 'Разбор выгрузки', [edge('jira', 'ABC-12')], { at: 5 }))
  a.put('http', thing('http:r1', 'POST /export', [edge('endpoint', '/export')]), thing('http:r2', 'GET /login', [edge('endpoint', '/login')]))
  a.write('Работа/Экспорт.md', '# Экспорт\n[ABC-12](qvarch://jira/ABC-12)\n```http\nPOST {{base}}/export\n```')
  a.write('Работа/Без запроса.md', 'про [ABC-12](qvarch://jira/ABC-12)')
  a.write('Личное/Рецепты.md', 'тоже про [ABC-12](qvarch://jira/ABC-12)')
  return a
}

describe('the app-wide search', () => {
  let close: (() => void) | undefined
  afterEach(() => close?.())

  it('a task’s key: the task first, and what it is tied to, told how', () => {
    const a = work()
    close = a.close
    const r = a.graph.find({ query: 'ABC-12' })
    expect(r.groups[0]).toMatchObject({ kind: 'task', hits: [{ id: 'task:ABC-12' }, { id: 'task:ABC-120' }] })
    expect(r.related?.of.id).toBe('task:ABC-12')
    const ties = Object.fromEntries(r.related!.ties.map((t) => [t.hit.id, t.why]))
    expect(ties['note:Работа/Экспорт.md']).toBe('ссылается сюда')
    expect(ties['entry:2026-12-08/e1']).toBe('ссылается сюда')
    expect(ties['http:r1']).toBe('через заметку «Экспорт»')
    expect(ties['http:r2']).toBeUndefined()
  })

  it('within: only what is tied to every one named', () => {
    const a = work()
    close = a.close
    expect(a.found({ within: ['task:ABC-12', 'kind:note', 'feature:block:http'] })).toEqual(['note: Работа/Экспорт.md'])
    expect(a.found({ within: ['task:ABC-12', 'kind:entry'] })).toEqual(['entry: 2026-12-08/e1'])
    expect(a.found({ query: 'рецепты', within: ['task:ABC-12'] })).toEqual(['note: Личное/Рецепты.md'])
    expect(a.found({ query: 'login', within: ['task:ABC-12'] })).toEqual([])
    expect(a.found({ within: ['kind:http'] })).toEqual(['http: r1, r2'])
    expect(() => a.found({ within: ['что-то'] })).toThrow(/within/)
  })

  it('held to a note: every place of its own text, in the order they stand; what is tied to it — beside', () => {
    const a = app()
    close = a.close
    a.write('Планы/Проект.md', '# Проект\n\nнадо сделать поиск\nдругое\n\n## Потом\n\nещё Сделать отчёт клиенту\n[[Рядом]]')
    a.write('Рядом.md', 'сделать тут')
    a.write('Чужая.md', 'сделать там')
    const inside = (query: string, more: Partial<FindAsk> = {}) => a.graph.find({ query, within: ['note:Планы/Проект.md'], ...more }).inside
    expect(inside('сделать')).toEqual([
      {
        of: { id: 'note:Планы/Проект.md', title: 'Проект' },
        hits: [
          expect.objectContaining({ id: 'note:Планы/Проект.md', ref: 'Планы/Проект.md#L3', snippet: 'надо сделать поиск' }),
          expect.objectContaining({ ref: 'Планы/Проект.md#L8', snippet: 'ещё Сделать отчёт клиенту' }),
        ],
        more: 0,
      },
    ])
    expect(a.found({ query: 'сделать', within: ['note:Планы/Проект.md'] })).toEqual(['note: Рядом.md'])
    // (the notebook it lives in named first — the same; a kind it is not of — nothing of it)
    expect(inside('отчет', { within: ['kind:note', 'note:Планы/Проект.md'] })![0].hits.map((h) => h.ref)).toEqual(['Планы/Проект.md#L8'])
    expect(inside('сделать', { within: ['kind:task', 'note:Планы/Проект.md'] })).toBeUndefined()
    // (the line with the most of the words; typed in the other layout)
    expect(inside('сделать отчёт')![0].hits.map((h) => h.ref)).toEqual(['Планы/Проект.md#L8'])
    expect(inside('cltkfnm')![0].hits).toHaveLength(2)
    expect(inside('сделать', { limit: 1 })![0]).toMatchObject({ more: 1 })
    // (its name alone is no place; no words — nothing to look for; closed to the agent — nothing)
    expect(inside('нетакого')).toBeUndefined()
    expect(inside('')).toBeUndefined()
    expect(inside('сделать', { folders: ['Другое'] })).toBeUndefined()
  })
  it('a word far in a long line is found, told with what is around it', () => {
    const a = app()
    close = a.close
    a.write('Долгая.md', `начало ${'слово '.repeat(600)}искомое ${'дальше '.repeat(50)}`)
    expect(a.found('искомое')).toEqual(['note: Долгая.md'])
    const [place] = a.graph.find({ query: 'искомое', within: ['note:Долгая.md'] }).inside![0].hits
    expect(place.ref).toBe('Долгая.md#L1')
    expect(place.snippet).toContain('искомое')
    expect(place.snippet!.length).toBeLessThan(200)
  })
  it('held to folders: only their notes, no other kinds, nothing of the rest in the reasons', () => {
    const a = work()
    close = a.close
    const r = a.graph.find({ query: 'ABC-12', folders: ['Работа'] })
    expect(r.groups.map((g) => g.kind)).toEqual(['note'])
    expect(r.groups[0].hits.map((h) => h.id).sort()).toEqual(['note:Работа/Без запроса.md', 'note:Работа/Экспорт.md'])
    const one = a.graph.find({ query: 'Экспорт', folders: ['Работа'] })
    expect(one.related?.of.id).toBe('note:Работа/Экспорт.md')
    expect(JSON.stringify(one)).not.toMatch(/Личное|Рецепты|entry:|http:|task:/)
    expect(a.graph.related('task:ABC-12', ['Работа'])).toEqual([])
    expect(a.found({ query: 'рецепты', folders: ['Работа'] })).toEqual([])
  })

  it('words however typed: another layout, ё, a word’s form', () => {
    const a = app()
    close = a.close
    a.write('Тема встречи.md', 'текст')
    a.write('Тёмная.md', 'другой')
    expect(a.found('ntvf')).toEqual(['note: Тема встречи.md'])
    expect(a.found('темная')).toEqual(['note: Тёмная.md'])
    expect(a.found('встречу')).toEqual(['note: Тема встречи.md'])
    expect(a.found('ничего такого')).toEqual([])
    expect(a.found('')).toEqual([])
  })

  it('a note found by its text: once, with the place and its words; a board by its name', () => {
    const a = app()
    close = a.close
    a.write('План.md', '# План\n\nсначала выгрузка плана клиентам')
    a.write('Схема.qboard', '{}')
    const [g] = a.graph.find({ query: 'выгрузка' }).groups
    expect(g.hits).toHaveLength(1)
    expect(g.hits[0]).toMatchObject({ id: 'note:План.md', title: 'План', ref: 'План.md#L1-L3' })
    expect(g.hits[0].snippet).toContain('выгрузка')
    expect(a.graph.find({ query: 'план' }).groups[0].hits).toHaveLength(1)
    expect(a.found('схема')).toEqual(['board: Схема.qboard'])
  })

  it('renamed — tied under its new path; deleted — gone; just saved — there', () => {
    const a = work()
    close = a.close
    const notesOf = () => a.graph.related('task:ABC-12').map((t) => t.hit.id).filter((id) => id.startsWith('note:Работа/Э') || id.startsWith('note:Архив'))
    expect(notesOf()).toEqual(['note:Работа/Экспорт.md'])
    a.move('Работа/Экспорт.md', 'Архив/Выгрузка.md')
    expect(notesOf()).toEqual(['note:Архив/Выгрузка.md'])
    a.remove('Архив/Выгрузка.md')
    expect(notesOf()).toEqual([])
    a.write('Архив/Новая.md', 'qvarch://jira/ABC-12')
    expect(notesOf()).toEqual(['note:Архив/Новая.md'])
    a.put('entry', thing('entry:2026-12-09/e2', 'Созвон'))
    expect(a.found('созвон')).toEqual(['entry: 2026-12-09/e2'])
  })

  it('links between notes resolved as the notebook does: by path, by name; and a chat a note links to', () => {
    const a = app()
    close = a.close
    a.put('chat', thing('chat:room-0001', 'Обсуждение'))
    a.write('А/Итоги.md', 'x')
    a.write('Б/Итоги.md', 'y')
    a.write('Ссылка.md', '[[Б/Итоги]] и [[Итоги]] qvarch://chat/room-0001')
    const why = (id: string) => Object.fromEntries(a.graph.related(id).map((t) => [t.hit.id, t.why]))
    expect(why('note:А/Итоги.md')['note:Ссылка.md']).toBe('ссылается сюда')
    expect(why('note:Б/Итоги.md')['note:Ссылка.md']).toBe('ссылается сюда')
    expect(why('note:Ссылка.md')).toMatchObject({ 'note:А/Итоги.md': 'ссылка отсюда', 'chat:room-0001': 'ссылка отсюда' })
    expect(why('chat:room-0001')['note:Ссылка.md']).toBe('ссылается сюда')
  })

  it('the text of the notes allowed is searched, however many others have the words', () => {
    const a = app()
    close = a.close
    for (let i = 0; i < 220; i++) a.write(`Личное/${i}.md`, 'выгрузка')
    a.write('Работа/Долгая.md', `${'слово '.repeat(120)} выгрузка [ABC-12](qvarch://jira/ABC-12)`)
    expect(a.found({ query: 'выгрузка', folders: ['Работа'] })).toEqual(['note: Работа/Долгая.md'])
    expect(a.found({ query: 'выгрузка', within: ['task:ABC-12'] })).toEqual(['note: Работа/Долгая.md'])
    // (a note closed to the agent has both words — the one open to it is still found by one)
    a.write('Личное/Оба.md', 'квартал итог')
    a.write('Работа/Один.md', 'квартал')
    expect(a.found({ query: 'квартал итог', folders: ['Работа'] })).toEqual(['note: Работа/Один.md'])
  })
  it('many things of one kind do not push out the others; the one named so is first', () => {
    const a = app()
    close = a.close
    a.put('entry', ...Array.from({ length: 600 }, (_, i) => thing(`entry:d/${i}`, `Разбор экспорта ${i}`, [], { at: i + 10 })), thing('entry:d/old', 'Экспорт', [], { at: 1 }))
    a.put('http', thing('http:r', 'Экспорт'))
    a.put('task', thing('task:ABC-12', 'ABC-12 Экспорт', [], { at: 2 }))
    const r = a.graph.find({ query: 'экспорт' })
    expect(r.groups.map((g) => g.kind).sort()).toEqual(['entry', 'http', 'task'])
    expect(r.groups.find((g) => g.kind === 'entry')?.hits[0].id).toBe('entry:d/old')
  })
  it('a pasted address finds what works with it, whatever its parameters', () => {
    const a = app()
    close = a.close
    const host = edge('host', 'example.com')
    a.put('http', thing('http:r1', 'Выгрузка', [edge('endpoint', '/export'), host]), thing('http:r2', 'Заказ', [edge('endpoint', '/orders/{}'), host]))
    a.write('Заметка.md', '```http\nPOST {{base}}/export\n```')
    expect(a.found('https://example.com/export?id=5')).toEqual(['note: Заметка.md', 'http: r1'])
    expect(a.found('/orders/42')).toEqual(['http: r2'])
    expect(a.found('https://example.com')).toEqual(['http: r1, r2'])
  })
  it('ё and е are one letter in a note’s text too', () => {
    const a = app()
    close = a.close
    a.write('Первая.md', 'тёмная материя')
    a.write('Вторая.md', 'зеленая трава')
    expect(a.found('темная')).toEqual(['note: Первая.md'])
    expect(a.found('зелёная')).toEqual(['note: Вторая.md'])
    expect(a.graph.find({ query: 'темная' }).groups[0].hits[0].snippet).toBe('тёмная материя')
  })
  it('the best is what is named so, not what only mentions the word', () => {
    const a = app()
    close = a.close
    a.put('task', thing('task:ABC-12', 'ABC-12 Сборка', [], { words: 'релиз' }))
    a.write('Релиз.md', 'x')
    const r = a.graph.find({ query: 'релиз' })
    expect(r.groups.map((g) => g.kind)).toEqual(['note', 'task'])
    expect(r.related?.of.id).toBe('note:Релиз.md')
  })

  it('a limit of hits a kind, the rest counted', () => {
    const a = app()
    close = a.close
    a.put('http', ...Array.from({ length: 30 }, (_, i) => thing(`http:r${i}`, `Выгрузка ${i}`)))
    expect(a.graph.find({ query: 'выгрузка' }).groups[0]).toMatchObject({ more: 25 })
    const [g] = a.graph.find({ query: 'выгрузка', limit: 100 }).groups
    expect([g.hits.length, g.more]).toEqual([20, 10])
  })
})
