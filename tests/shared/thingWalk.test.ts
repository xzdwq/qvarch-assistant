import { describe, expect, it } from 'vitest'
import type { GraphNode } from '../../src/shared/things/thing'
import { splitThingId } from '../../src/shared/things/thing'
import { thingKind } from '../../src/shared/things/things'
import { walkTies, type WalkEdge, type WalkGraph } from '../../src/shared/things/walk'

const key = (n: GraphNode) => `${n.kind}:${n.name}`
/** A graph of things written as `{ id: [title, 'kind:name'…] }`; `closed` — not to be shown. */
function graph(things: Record<string, [string, ...string[]]>, closed: string[] = []): WalkGraph {
  const edges = (id: string): WalkEdge[] => {
    return (things[id]?.slice(1) ?? []).map((s) => {
      const { kind, key: name } = splitThingId(s)
      return { node: { kind: kind as GraphNode['kind'], name }, label: name }
    })
  }
  const own = (id: string) => {
    const { kind, key: k } = splitThingId(id)
    return [thingKind(kind).node(k)]
  }
  return {
    thing: (id) => (things[id] && !closed.includes(id) ? { title: things[id][0], words: '', at: 0 } : undefined),
    edges,
    nodes: own,
    thingOf: (n) => Object.keys(things).find((id) => own(id).some((o) => key(o) === key(n))),
    holders: (n, limit) => Object.keys(things).filter((id) => edges(id).some((e) => key(e.node) === key(n))).slice(0, limit),
  }
}
const shown = (g: WalkGraph, from: string) => walkTies(from, g).map((t) => `${t.id}: ${t.why}`)

describe('the walk over the ties', () => {
  it('a task → the note naming it → the request with the note’s address, told how', () => {
    const g = graph({ 'task:ABC-12': ['ABC-12 Экспорт'], 'note:Экспорт.md': ['Экспорт', 'jira:ABC-12', 'endpoint:/export'], 'http:r1': ['POST /export', 'endpoint:/export'] })
    expect(shown(g, 'task:ABC-12')).toEqual(['note:Экспорт.md: ссылается сюда', 'http:r1: через заметку «Экспорт»'])
    expect(shown(g, 'http:r1')).toEqual(['note:Экспорт.md: общий адрес /export', 'task:ABC-12: через заметку «Экспорт»'])
  })
  it('what more than 50 things have ties nothing; its own references are shown however many', () => {
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`entry:d/${i}`, ['Блок', 'host:example.com'] as [string, ...string[]]]))
    expect(shown(graph({ 'http:r': ['Запрос', 'host:example.com'], ...many(50) }), 'http:r')).toEqual([])
    expect(shown(graph({ 'http:r': ['Запрос', 'host:example.com'], ...many(49) }), 'http:r').length).toBeGreaterThan(0)
    const refs = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`entry:d/${i}`, ['Блок', 'jira:ABC-12'] as [string, ...string[]]]))
    const ties = walkTies('task:ABC-12', graph({ 'task:ABC-12': ['Задача'], ...refs, 'note:a.md': ['А', 'jira:ABC-12', 'endpoint:/x'], 'http:r': ['Запрос', 'endpoint:/x'] }))
    // (a kind never crowds the others out)
    expect(ties.map((t) => t.id)).toEqual(expect.arrayContaining(['note:a.md', 'http:r', 'entry:d/0']))
    expect(ties.length).toBeLessThanOrEqual(40)
  })
  it('a loop ends; a thing is there once, by its best reason, and never itself', () => {
    const g = graph({ 'note:a.md': ['А', 'note:b', 'tag:x'], 'note:b.md': ['Б', 'note:a', 'tag:x'] })
    expect(shown(g, 'note:a.md')).toEqual(['note:b.md: ссылается сюда'])
  })
  it('a closed thing is neither shown nor a way', () => {
    const g = graph({ 'task:ABC-12': ['Задача'], 'note:s.md': ['Закрытая', 'jira:ABC-12', 'endpoint:/x'], 'http:r': ['Запрос', 'endpoint:/x'] }, ['note:s.md'])
    expect(shown(g, 'task:ABC-12')).toEqual([])
    expect(shown(graph({ 'task:ABC-12': ['Задача'], 'note:a.md': ['А', 'jira:ABC-12'] }, ['task:ABC-12']), 'task:ABC-12')).toEqual([])
  })
  it('what weighs nothing is no tie', () => {
    expect(shown(graph({ 'note:a.md': ['А', 'feature:block:http', 'emoji:😀'], 'note:b.md': ['Б', 'feature:block:http', 'emoji:😀'] }), 'note:a.md')).toEqual([])
  })
})
