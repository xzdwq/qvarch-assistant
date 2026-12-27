import { beforeEach, describe, expect, it, vi } from 'vitest'
import { kv, type HttpDoc, type HttpRequest } from '../../src/shared/http'
import { infoMd, parseInfo } from '../../src/notebook/domain/blockInfo'
import * as engine from '../../src/notebook/engine'
import { setRunApi } from '../../src/notebook/engine/runApi'
import { runnableKind } from '../../src/notebook/blocks/specs'

const doc = (): HttpDoc => ({ v: 1, items: [], vars: [kv('base', 'common')], envs: [{ id: 'a', name: 'A', vars: [kv('base', 'a')] }, { id: 'b', name: 'Second one', vars: [kv('only', 'b')] }], env: 'a' })
const httpRun = vi.fn(async (_req: HttpRequest, _doc: HttpDoc, _runId?: string, _by?: { limited?: boolean }) => ({ response: { status: 200, statusText: 'OK', headers: [], body: '{}', time: 1, size: 2, url: '' }, hasResult: false, logs: [], vars: {}, chain: [] }))
setRunApi({ runLoad: async () => undefined, runSave: async () => undefined, httpLoad: async () => doc(), httpRun, httpAbort: async () => undefined, onHttpFeed: () => () => undefined } as unknown as Parameters<typeof setRunApi>[0])
beforeEach(() => httpRun.mockClear())

let n = 0
async function run(info: string, body: string) {
  const path = `t/env${++n}.md`
  const ok = await engine.runBlockAt(path, '', { kind: runnableKind('http'), info: parseInfo(info), body, line: 1 })
  return { ok, run: Object.values(engine.noteRun(path).runs)[0] }
}

describe('a note’s request and the environments of the HTTP section', () => {
  it('the info line keeps the environment’s name, spaces and all', () => {
    expect(infoMd(parseInfo('http env=Second%20one name=x'))).toBe('http name=x env=Second%20one')
    expect(parseInfo('http env=100%25').env).toBe('100%')
  })
  it('none named — the one picked in the section; named — that one', async () => {
    await run('http name=x', 'GET https://{{base}}')
    expect(httpRun.mock.calls[0][1].env).toBe('a')
    await run('http name=x env=Second%20one', 'GET https://{{base}}')
    expect(httpRun.mock.calls[1][1].env).toBe('b')
  })
  it('a named one that is not there: an error, nothing sent', async () => {
    const r = await run('http name=x env=Gone', 'GET https://{{base}}')
    expect(r.ok).toBe(false)
    expect(r.run.error).toMatch(/нет окружения «Gone»/)
    expect(httpRun).not.toHaveBeenCalled()
  })
  it('`live` by hand — to its stop, `timeout=` is for the connection only; in a batch and without it — the time holds', async () => {
    const told = () => httpRun.mock.calls.map(([req, , , by]) => [req.options?.timeoutSec, req.options?.streamSec, by?.limited])
    await run('http name=x live timeout=15', 'wss://a.example')
    await run('http name=x timeout=15', 'wss://a.example')
    const path = `t/env${++n}.md`
    await engine.runAll(path, '```http name=x live timeout=15\nwss://a.example\n```\n')
    expect(told()).toEqual([
      [15, undefined, false],
      [15, 15, true],
      [15, 15, true],
    ])
  })
  it('missing — only what neither the note nor that environment has', async () => {
    const r = await run('http name=x env=Second%20one', 'GET https://{{base}}/{{only}}/{{nobody}}')
    expect(r.run.request?.missing).toEqual(['nobody'])
  })
})
