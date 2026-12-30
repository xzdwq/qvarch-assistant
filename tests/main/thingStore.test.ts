import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openGraphDb } from '../../src/main/vault/graphDb'
import { ThingStore } from '../../src/main/things/thingStore'
import type { Thing } from '../../src/shared/things/thing'
import type { GraphEdge } from '../../src/shared/notebook/graph'
import { testDir } from '../testTemp'

const endpoint = (name: string): GraphEdge => ({ type: 'calls', kind: 'endpoint', name, label: name, line: 0 })
const thing = (id: string, title: string, more: Partial<Thing> = {}): Thing => ({ id, title, words: '', at: 0, edges: [], ...more })

describe('the things kept', () => {
  let close: (() => void) | undefined
  afterEach(() => close?.())
  const store = () => {
    const db = openGraphDb(join(testDir('things-'), 'graph.db'))
    close = () => db.close()
    return new ThingStore(db)
  }

  it('a batch the same as before is not written again', () => {
    const s = store()
    const things = [thing('http:r1', 'Экспорт', { edges: [endpoint('/export')] })]
    expect(s.putBatch('http', 'all', things)).toBe(true)
    expect(s.putBatch('http', 'all', things)).toBe(false)
    expect(s.putBatch('http', 'all', [thing('http:r1', 'Экспорт 2')])).toBe(true)
  })
  it('a batch anew: what is not in it any more is gone with its ties; other batches stay', () => {
    const s = store()
    s.putBatch('entry', '2026-12-01', [thing('entry:a', 'А', { edges: [endpoint('/a')] }), thing('entry:b', 'Б', { edges: [endpoint('/b')] })])
    s.putBatch('entry', '2026-12-02', [thing('entry:c', 'В', { edges: [endpoint('/b')] })])
    s.putBatch('entry', '2026-12-01', [thing('entry:a', 'А', { edges: [endpoint('/a')] })])
    expect(s.get(['entry:a', 'entry:b', 'entry:c']).map((t) => t.id).sort()).toEqual(['entry:a', 'entry:c'])
    expect(s.holders('endpoint', '/b', 10)).toEqual(['entry:c'])
    s.dropBatch('entry', '2026-12-02')
    expect(s.batchesOf('entry')).toEqual(['2026-12-01'])
    expect(s.holders('endpoint', '/b', 10)).toEqual([])
    expect(s.get(['entry:c'])).toEqual([])
  })
  it('an empty batch is a batch: read, nothing in it', () => {
    const s = store()
    s.putBatch('entry', '2026-12-01', [])
    expect(s.batchesOf('entry')).toEqual(['2026-12-01'])
  })
  it('found by every stem of its name and words, the newest first; ё is е, % and _ are themselves', () => {
    const s = store()
    s.putBatch('task', 'own', [thing('task:Q-1', 'Тёмная тема', { at: 1 }), thing('task:Q-2', 'Тема', { words: 'темнее', at: 2 }), thing('task:Q-3', 'Скидка 100%', { at: 3 }), thing('task:Q-4', 'a_b')])
    s.putBatch('chat', 'all', [thing('chat:x', 'Тёмная комната', { at: 9 })])
    expect(s.match(['темн'], undefined, 10).map((t) => t.id)).toEqual(['chat:x', 'task:Q-2', 'task:Q-1'])
    expect(s.match(['темн', 'тем'], ['task'], 10).map((t) => t.id)).toEqual(['task:Q-2', 'task:Q-1'])
    expect(s.match(['%'], undefined, 10).map((t) => t.id)).toEqual(['task:Q-3'])
    expect(s.match(['a_'], undefined, 10).map((t) => t.id)).toEqual(['task:Q-4'])
    expect(s.match([], undefined, 10)).toEqual([])
    expect(s.match(['темн'], [], 10)).toEqual([])
    // (no words but the kinds named — the newest of them)
    expect(s.match([], ['task'], 2).map((t) => t.id)).toEqual(['task:Q-3', 'task:Q-2'])
  })
  it('found by the node it is; the holders of a node — the newest first when asked so', () => {
    const s = store()
    const on = (id: string, at: number) => thing(id, id, { at, edges: [{ type: 'mentions', kind: 'jira', name: 'Q-1', label: 'Q-1', line: 0 }] })
    s.putBatch('entry', 'd', [on('entry:d/a', 1), on('entry:d/b', 3), on('entry:d/c', 2)])
    s.putBatch('task', 'own', [thing('task:Q-1', 'Тема')])
    expect(s.byNode({ kind: 'jira', name: 'Q-1' })).toBe('task:Q-1')
    expect(s.byNode({ kind: 'event', name: 'b' })).toBe('entry:d/b')
    expect(s.byNode({ kind: 'jira', name: 'Q-2' })).toBeUndefined()
    expect(s.holders('jira', 'Q-1', 2, true)).toEqual(['entry:d/b', 'entry:d/c'])
  })
  it('its row and its edges as they were given', () => {
    const s = store()
    s.putBatch('http', 'all', [thing('http:r1', 'Экспорт', { words: 'POST /export', at: 5, edges: [endpoint('/export')] })])
    expect(s.get(['http:r1'])).toEqual([{ id: 'http:r1', kind: 'http', title: 'Экспорт', words: 'POST /export', at: 5 }])
    expect(s.edgesOf('http:r1')).toEqual([endpoint('/export')])
  })
})
