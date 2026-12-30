import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_FEATURES, FEATURE_KINDS, featureKindFiles } from '../../src/renderer/src/app/search/features/appFeatures'
import { GRAPH_NODE_KINDS } from '../../src/shared/notebook/graph'
import { FeatureGraph, type AppFeature } from '../../src/shared/things/feature'
import { splitThingId } from '../../src/shared/things/thing'
import { THING_KINDS } from '../../src/shared/things/things'

const DIR = join(__dirname, '../../src/renderer/src/app/search')
const foldersIn = (dir: string) => readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory())
const graph = new FeatureGraph(APP_FEATURES)

describe('the app’s functions as the search has them: from their modules', () => {
  it('every folder is a kind of functions; one opened in the window has its opener', () => {
    for (const f of featureKindFiles()) expect(f.kind, `${f.file}: no \`kind\``).toBeTruthy()
    expect(FEATURE_KINDS.map((k) => k.id).sort()).toEqual(foldersIn(join(DIR, 'features')).sort())
    for (const k of FEATURE_KINDS) {
      expect(existsSync(join(DIR, 'features', k.id, 'view.ts')), `features/${k.id}/view.ts`).toBe(k.way === 'window')
      const from = [...readFileSync(join(DIR, 'features', k.id, 'kind.ts'), 'utf8').matchAll(/from\s+'([^']+)'/g)].map((m) => m[1])
      for (const f of from) expect(f.startsWith('.'), `${k.id}: ${f}`).toBe(true)
    }
    expect(new Set(FEATURE_KINDS.map((k) => k.order)).size).toBe(FEATURE_KINDS.length)
  })
  it('every kind of things has its opener in the window', () => {
    expect(readdirSync(join(DIR, 'things')).filter((f) => f !== 'thingViews.ts').map((f) => f.replace(/\.ts$/, '')).sort()).toEqual(THING_KINDS.map((k) => k.id).sort())
  })
  it('ids: each once, and none taken for a thing or a node of the graph', () => {
    const ids = APP_FEATURES.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThan(80)
    const taken = new Set<string>([...THING_KINDS.map((k) => k.id), ...GRAPH_NODE_KINDS])
    for (const k of FEATURE_KINDS) expect(taken.has(k.id), k.id).toBe(false)
    for (const f of APP_FEATURES) expect(splitThingId(f.id).kind).toBe(f.kind)
  })
  it('each says its words, its name, its icon; what it goes with is there', () => {
    for (const f of APP_FEATURES) {
      expect(f.words.length, f.id).toBeGreaterThan(0)
      for (const w of f.words) expect(w.trim().length, `${f.id}: «${w}»`).toBeGreaterThan(0)
      expect(f.title.length, f.id).toBeGreaterThan(0)
      expect(f.icon.length, f.id).toBeGreaterThan(0)
      for (const id of [...f.relates, ...(f.home ? [f.home] : [])]) expect(graph.get(id), `${f.id} → ${id}`).toBeTruthy()
    }
    for (const k of THING_KINDS) if (k.home) expect(graph.get(k.home), `${k.id} → ${k.home}`).toBeTruthy()
  })
  it('each is found by its name and by every word of its own', () => {
    for (const f of APP_FEATURES) for (const w of [f.title, ...f.words]) expect(graph.find(w).some((x) => x.feature.id === f.id && x.weight >= 1000), `${f.id}: «${w}»`).toBe(true)
  })
})

describe('the functions found', () => {
  const f = (id: string, title: string, words: string[], more: Partial<AppFeature> = {}): AppFeature => ({ id, kind: splitThingId(id).kind, title, hint: '', icon: 'x', words, relates: [], way: 'window', ...more })
  const g = new FeatureGraph([f('section:a', 'Настройки', ['settings']), f('setting:look', 'Оформление', ['тема', 'theme'], { home: 'section:a', relates: ['setting:pen'] }), f('setting:pen', 'Планшет', ['tablet'])])
  const ids = (q: string) => g.find(q).map((x) => x.feature.id)
  it('by a word, its form, its start, with the place it is in; not by a letter inside a word', () => {
    expect(ids('Тема')).toEqual(['setting:look'])
    expect(ids('планшеты')).toEqual(['setting:pen'])
    expect(ids('план')).toEqual(['setting:pen'])
    expect(ids('настройки тема')).toEqual(['setting:look'])
    expect(ids('формлен')).toEqual([])
    expect(ids('')).toEqual([])
  })
  it('what one goes with: said on one side, seen from both; what it is in, and what is in it', () => {
    expect([...g.near('setting:pen')]).toEqual(['setting:look'])
    expect([...g.near('setting:look')].sort()).toEqual(['section:a', 'setting:pen'])
    expect([...g.near('section:a')]).toEqual(['setting:look'])
  })
})
