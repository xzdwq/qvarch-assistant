import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openGraphDb } from '../../src/main/vault/graphDb'
import { ThingIndexer } from '../../src/main/things/thingIndexer'
import type { ThingHost, ThingSource } from '../../src/main/things/thingSource'
import { ThingStore } from '../../src/main/things/thingStore'
import type { Thing } from '../../src/shared/things/thing'
import { testDir } from '../testTemp'

const thing = (id: string): Thing => ({ id, title: id, words: '', at: 0, edges: [] })

/** A source of the test's own data; `tell` — a batch of it changed. */
function fake(data: Record<string, string[]>) {
  let tell: (batch: string) => void = () => undefined
  let broken = false
  const source: ThingSource = {
    batches: () => Object.keys(data),
    read: (_h, batch) => {
      if (broken) throw new Error('не читается')
      return (data[batch] ?? []).map(thing)
    },
    watch: (_h, changed) => void (tell = changed),
  }
  return { source, data, tell: (batch: string) => tell(batch), breakIt: () => (broken = true) }
}

describe('the things kept up to date', () => {
  beforeEach(() => void vi.useFakeTimers())
  let close: Array<() => void> = []
  afterEach(() => {
    for (const c of close) c()
    close = []
    vi.useRealTimers()
  })
  const open = () => {
    const db = openGraphDb(join(testDir('things-ix-'), 'graph.db'))
    close.push(() => db.close())
    return new ThingStore(db)
  }
  const start = (store: ThingStore, sources: Record<string, ThingSource>) => {
    const ix = new ThingIndexer(() => store, sources, {} as ThingHost)
    close.unshift(() => ix.close())
    ix.start()
    return ix
  }
  const ids = (s: ThingStore, ...want: string[]) => s.get(want).map((t) => t.id).sort()

  it('everything is read after the start; a change — once it settles, or at once when asked', () => {
    const s = open()
    const a = fake({ '1': ['entry:a'] })
    const ix = start(s, { entry: a.source })
    expect(ids(s, 'entry:a')).toEqual([])
    expect(ix.behind).toBe(true)
    vi.advanceTimersByTime(6000)
    expect(ids(s, 'entry:a')).toEqual(['entry:a'])
    expect(ix.behind).toBe(false)
    a.data['1'] = ['entry:a', 'entry:b']
    a.tell('1')
    ix.flush()
    expect(ids(s, 'entry:b')).toEqual(['entry:b'])
    a.data['1'] = ['entry:c']
    a.tell('1')
    vi.advanceTimersByTime(4000)
    expect(ids(s, 'entry:a', 'entry:b', 'entry:c')).toEqual(['entry:c'])
  })
  it('a block moved to another day is only there', () => {
    const s = open()
    const a = fake({ '1': ['entry:1/a'], '2': [] })
    const ix = start(s, { entry: a.source })
    vi.advanceTimersByTime(6000)
    a.data['1'] = []
    a.data['2'] = ['entry:2/a']
    a.tell('1')
    a.tell('2')
    ix.flush()
    expect(ids(s, 'entry:1/a', 'entry:2/a')).toEqual(['entry:2/a'])
  })
  it('a batch, a kind gone while the app was closed — dropped at the start', () => {
    const s = open()
    s.putBatch('entry', 'old', [thing('entry:old')])
    s.putBatch('removed', 'all', [thing('removed:x')])
    start(s, { entry: fake({ '1': ['entry:a'] }).source })
    vi.advanceTimersByTime(6000)
    expect(ids(s, 'entry:old', 'removed:x', 'entry:a')).toEqual(['entry:a'])
  })
  it('a source that fails keeps what was read before; the others go on', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const s = open()
    s.putBatch('http', 'all', [thing('http:r1')])
    const http = fake({ all: ['http:r2'] })
    http.breakIt()
    const chat: ThingSource = { batches: () => { throw new Error('нет') }, read: () => [], watch: () => undefined }
    s.putBatch('chat', 'all', [thing('chat:x')])
    start(s, { http: http.source, chat, entry: fake({ '1': ['entry:a'] }).source })
    vi.advanceTimersByTime(6000)
    expect(ids(s, 'http:r1', 'http:r2', 'chat:x', 'entry:a')).toEqual(['chat:x', 'entry:a', 'http:r1'])
  })
  it('a change that comes while the start’s reading goes on is not lost', () => {
    const s = open()
    const a = fake(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [String(i), [`entry:${i}`]])))
    const ix = start(s, { entry: a.source })
    vi.advanceTimersByTime(5000)
    a.data['0'] = ['entry:new']
    a.tell('0')
    vi.advanceTimersByTime(20_000)
    expect(ids(s, 'entry:0', 'entry:new', 'entry:49')).toEqual(['entry:49', 'entry:new'])
    ix.close()
    a.tell('1')
    expect(() => ix.flush()).not.toThrow()
  })
})
