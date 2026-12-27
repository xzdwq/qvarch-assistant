import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyHttpDoc, kv, newRequest, type HttpDoc, type HttpRequest, type HttpRunResult } from '../../src/shared/http'

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(`enc:${s}`),
    decryptString: (b: Buffer) => b.toString().replace(/^enc:/, ''),
  },
}))
const { HttpClient } = await import('../../src/main/http')

let dir = ''
/** What happens while a request is on its way (someone edits the collection). */
let meanwhile: () => void = () => {}
const asked: string[] = []
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'http-vars-'))
  meanwhile = () => {}
  asked.length = 0
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    meanwhile()
    return new Response('{}', { status: 200 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})

const req = (name: string, post = ''): HttpRequest => ({ ...newRequest(name), url: 'https://api.test/{{tok}}', post })
function setup(doc: Partial<HttpDoc>) {
  const http = new HttpClient(dir)
  http.save({ ...emptyHttpDoc(), ...doc })
  const save = vi.spyOn(http, 'save')
  const edit = (f: (d: HttpDoc) => void) => {
    const d = http.load()
    f(d)
    http.save(d)
    save.mockClear()
  }
  return { http, save, edit, rows: () => http.load().vars.map((v) => `${v.key}=${v.value}`) }
}

describe('the variables of a run in the collection', () => {
  it('no script changed any: the file is not written, an edit made meanwhile stays', async () => {
    const { http, save, edit, rows } = setup({ vars: [kv('tok', 'a'), kv('gone', '1')] })
    meanwhile = () => edit((d) => (d.vars = [kv('tok', 'typed')]))
    const out = await http.run(req('r', "qa.set('tok', 'a')"), http.load())
    expect(out.vars).toEqual({})
    expect(save).not.toHaveBeenCalled()
    expect(rows()).toEqual(['tok=typed'])
  })
  it('only what a script set is written: into the row that is on, still secret; a deleted one does not come back', async () => {
    const { http, edit, rows } = setup({ vars: [kv('tok', 'old', false), { ...kv('tok', 'a'), secret: true }, kv('gone', '1')] })
    meanwhile = () => edit((d) => d.vars.pop())
    const out = await http.run(req('r', "qa.set('tok', 'b')"), http.load())
    expect(out.vars).toEqual({ tok: 'b' })
    expect(rows()).toEqual(['tok=old', 'tok=b'])
    expect(readFileSync(join(dir, 'http.json'), 'utf8')).not.toContain('"b"')
  })
  it('a chain: a value set passes on; each step tells and writes its own changes only', async () => {
    const items = [req('1', "qa.set('tok', 'b')"), req('2'), req('3', "qa.set('n', qa.get('tok') + '!')")]
    const { http, edit, rows } = setup({ items, vars: [kv('tok', 'a')] })
    // after the first step has written its value, it is edited by hand
    meanwhile = () => asked.length === 2 && edit((d) => (d.vars[0].value = 'typed'))
    const steps: HttpRunResult[] = []
    await http.chain({ ids: items.map((x) => x.id), stopOn: '' }, http.load(), {}, (s) => steps.push(s.out))
    expect(asked).toEqual(['https://api.test/a', 'https://api.test/b', 'https://api.test/b'])
    expect(steps.map((s) => s.vars)).toEqual([{ tok: 'b' }, {}, { n: 'b!' }])
    expect(rows()).toEqual(['tok=typed', 'n=b!'])
  })
})
