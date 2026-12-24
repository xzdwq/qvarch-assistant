import { describe, expect, it, vi } from 'vitest'
import type { ExtensionStore } from '../../src/main/extensions/extensionStore'
import { newExtension, type BrowserExtension } from '../../src/shared/extensions/model'

// (the search's process never answers: what is queued stays queued)
vi.mock('electron', () => ({ app: {}, BrowserWindow: class {}, utilityProcess: { fork: () => ({ on: () => undefined, once: () => undefined, postMessage: () => undefined, kill: () => true, stderr: null, stdout: null }) } }))
const { ResponseSearch } = await import('../../src/main/extensions/responseSearch')

const PAGE = 'https://site.test/'
const searching = (id: string, patch: Partial<BrowserExtension['search']> = {}): BrowserExtension => {
  const x = newExtension(id, 'site.test')
  return { ...x, search: { ...x.search, on: true, query: 'слово', maxMb: 500, ...patch } }
}
function make(...list: BrowserExtension[]) {
  const store = { list: () => list, get: (id: string) => list.find((x) => x.id === id), hits: () => [], setHits: () => undefined }
  return new ResponseSearch('worker.js', store as unknown as ExtensionStore, { hits: () => undefined, status: () => undefined })
}
const json = { url: 'https://site.test/api/list', cdpType: 'Fetch', mime: 'application/json' }

describe("the extensions' search in answers", () => {
  it('only the answers some extension looks into are wanted', () => {
    const s = make(searching('a', { urlHas: '/api/' }))
    expect(s.wants(PAGE, json)).toBe(true)
    expect(s.wants(PAGE, { ...json, url: 'https://site.test/other' })).toBe(false)
    expect(s.wants(PAGE, { ...json, cdpType: 'Media', mime: 'video/mp4' })).toBe(false)
    expect(s.wants('https://another.test/', json)).toBe(false)
    s.pause(true)
    expect(s.wants(PAGE, json)).toBe(false)
  })
  it('an extension deleted gives its room in the queue back', () => {
    const s = make(searching('a', { types: ['fetch'] }), searching('b', { types: ['document'] }))
    const big = 'x'.repeat(140 * 1024 * 1024)
    const offer = (r: object) => s.offer(PAGE, { ...json, method: 'GET', body: big, base64: false, ...r })
    // (the first is being looked into, two more fill the queue)
    for (let i = 0; i < 3; i++) offer({})
    expect(s.getStatus().queued).toBe(2)
    s.forget('a')
    expect(s.getStatus().queued).toBe(0)
    offer({ cdpType: 'Document', mime: 'text/html' })
    expect(s.getStatus()).toMatchObject({ queued: 1, skipped: 0 })
    s.stop()
  })
})
