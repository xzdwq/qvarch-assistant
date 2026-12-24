import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BrowserStore } from '../../src/main/browser/browserStore'
import { JsonFile } from '../../src/main/browser/jsonFile'
import type { Tab } from '../../src/main/browser/tab'
import { testDir } from '../testTemp'

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, any>
let dir: string
beforeEach(() => void (dir = testDir('browser-store-')))
afterEach(() => vi.restoreAllMocks())

describe('JsonFile: written in the background', () => {
  it('many changes — one write, with the last state', async () => {
    const file = join(dir, 'a.json')
    let n = 0
    const taken = vi.fn(() => ({ n }))
    const out = new JsonFile(file, taken)
    for (n = 1; n < 50; n++) out.soon(30)
    await vi.waitFor(() => expect(read(file)).toEqual({ n: 50 }))
    expect(taken).toHaveBeenCalledTimes(1)
  })
  it('changing all the time does not put the write off', async () => {
    const file = join(dir, 'a.json')
    const out = new JsonFile(file, () => ({ ok: true }))
    const t = setInterval(() => out.soon(100), 10)
    try {
      await vi.waitFor(() => expect(existsSync(file)).toBe(true), 1500)
    } finally {
      clearInterval(t)
      out.flush()
    }
  })
  it('a sooner change does not wait for the later one', async () => {
    const file = join(dir, 'a.json')
    const out = new JsonFile(file, () => ({ ok: true }))
    out.soon(60_000)
    out.soon(0)
    await vi.waitFor(() => expect(existsSync(file)).toBe(true))
  })
  it('changed during a write: written again after it', async () => {
    const file = join(dir, 'a.json')
    let v = 'x'.repeat(5_000_000)
    let started = false
    const out = new JsonFile(file, () => ((started = true), { v }))
    out.soon(0)
    await vi.waitFor(() => expect(started).toBe(true), { interval: 1 })
    v = 'last'
    out.soon(0)
    await vi.waitFor(() => expect(read(file)).toEqual({ v: 'last' }), 5000)
  })
  it('the quit during a write: the last state stays, the old write never comes over it', async () => {
    const file = join(dir, 'a.json')
    let v = 'x'.repeat(5_000_000)
    let started = false
    const out = new JsonFile(file, () => ((started = true), { v }))
    out.soon(0)
    await vi.waitFor(() => expect(started).toBe(true), { interval: 1 })
    v = 'last'
    out.flush()
    expect(read(file)).toEqual({ v: 'last' })
    await vi.waitFor(() => expect(readdirSync(dir)).toEqual(['a.json']), 5000)
    expect(read(file)).toEqual({ v: 'last' })
  })
  it('nothing changed — a flush writes nothing', () => {
    new JsonFile(join(dir, 'a.json'), () => ({})).flush()
    expect(existsSync(join(dir, 'a.json'))).toBe(false)
  })
})

describe('the browser history on the disk', () => {
  const tab = () => ({ visit: undefined }) as unknown as Tab
  const store = (tabs: Tab[] = []) => new BrowserStore(dir, () => tabs, () => undefined)

  it('pages opened are not written each at once, the quit writes them', () => {
    const s = store()
    for (let i = 0; i < 20; i++) s.visit(tab(), `https://site.test/${i}`, 'Страница', true)
    expect(existsSync(join(dir, 'browser-history.json'))).toBe(false)
    s.flush()
    expect(read(join(dir, 'browser-history.json')).visits).toHaveLength(20)
    expect(read(join(dir, 'browser.json')).history).toHaveLength(20)
  })
  it('deleted — gone from both files at once, not at the quit', async () => {
    const s = store()
    s.visit(tab(), 'https://site.test/secret', 'Страница', true)
    s.flush()
    s.clearHistory()
    await vi.waitFor(() => {
      expect(read(join(dir, 'browser-history.json')).visits).toEqual([])
      expect(read(join(dir, 'browser.json')).history).toEqual([])
    }, 400)
  })
  it('one opening deleted — the rest stay', async () => {
    const s = store()
    s.visit(tab(), 'https://site.test/a', 'А', true)
    s.visit(tab(), 'https://site.test/b', 'Б', true)
    s.flush()
    s.visitsDelete([s.visits().find((v) => v.url.endsWith('/a'))!.id])
    await vi.waitFor(() => expect(readFileSync(join(dir, 'browser-history.json'), 'utf8')).not.toContain('/a'), 400)
    expect(read(join(dir, 'browser-history.json')).visits).toHaveLength(1)
  })
  it('the sign-in domains: kept in the settings; a file without them — none', () => {
    writeFileSync(join(dir, 'browser.json'), JSON.stringify({ settings: { history: true } }))
    expect(store().settings.signInDomains).toBe('')
    writeFileSync(join(dir, 'browser.json'), JSON.stringify({ settings: { signInDomains: ' *.company.ru,\n a.ru ' } }))
    expect(store().settings.signInDomains).toBe('*.company.ru, a.ru')
  })
})
