import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyHttpDoc, findNode, kv, newRequest, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import { upsertHttpRequest } from '../../src/renderer/src/app/http/agentRequest'

vi.mock('electron', () => ({ safeStorage: { isEncryptionAvailable: () => false } }))
const { HttpClient } = await import('../../src/main/http')

const NASTY = 'a "b"\\\nc'
let dir = ''
const sent: string[] = []
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'http-json-'))
  sent.length = 0
  vi.stubGlobal('fetch', async (_url: string, o: { body?: string }) => {
    sent.push(String(o.body))
    return new Response(JSON.stringify({ name: NASTY }), { status: 200 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})
const jsonReq = (name: string, text: string, more: Partial<HttpRequest> = {}): HttpRequest => ({ ...newRequest(name), method: 'POST', url: 'https://api.test/', body: { mode: 'json', text, rawType: '', rows: [] }, ...more })

describe('a JSON body with variables, run', () => {
  it('a value set by the script before the request — a text, and an object as its JSON', async () => {
    const r = jsonReq('r', '{"t":"{{t}}","o":{{o}},"os":"{{o}}"}', { pre: { requests: [], script: `qa.set('t', ${JSON.stringify(NASTY)}); qa.set('o', { a: 'x"y' })` } })
    const out = await new HttpClient(dir).run(r, emptyHttpDoc())
    expect(out.error).toBeUndefined()
    expect(JSON.parse(sent[0])).toEqual({ t: NASTY, o: { a: 'x"y' }, os: '{"a":"x\\"y"}' })
  })
  it('a value taken from an answer — into the next request of a chain', async () => {
    const items = [jsonReq('1', '{}', { post: "qa.set('name', res.json().name)" }), jsonReq('2', '{"name":"{{name}}"}')]
    const doc: HttpDoc = { ...emptyHttpDoc(), items }
    await new HttpClient(dir).chain({ ids: items.map((x) => x.id), stopOn: 'error' }, doc, {}, () => {})
    expect(JSON.parse(sent[1])).toEqual({ name: NASTY })
  })
  it('a request saved by the AI (an object or a text for its body) runs the same', async () => {
    const doc: HttpDoc = { ...emptyHttpDoc(), vars: [kv('t', NASTY)] }
    for (const body of [{ q: 'id-{{t}}' }, '{"q":"id-{{t}}"}']) {
      const { id } = upsertHttpRequest(doc, { method: 'POST', url: 'https://api.test/', body })
      await new HttpClient(dir).run(findNode(doc.items, id) as HttpRequest, doc)
    }
    expect(sent.map((b) => JSON.parse(b))).toEqual([{ q: `id-${NASTY}` }, { q: `id-${NASTY}` }])
  })
})
