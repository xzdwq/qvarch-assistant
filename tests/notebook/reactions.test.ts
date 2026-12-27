import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { QaApi } from '../../src/shared/api'
import type { FeedHead, FeedMessage, FeedNews } from '../../src/shared/httpFeed'
import type { HttpRunResult } from '../../src/shared/http'
import { infoMd, parseInfo } from '../../src/notebook/domain/blockInfo'
import type { EmitBatch } from '../../src/notebook/domain/emits'
import { noteRun, runAll, runBlockAt, stopBlockAt, stopRunAll } from '../../src/notebook/engine'
import { setRunApi } from '../../src/notebook/engine/runApi'
import { runItemNamed } from '../../src/notebook/engine/runNote'
import { isLoopItem, itemName, runItemsIn } from '../../src/notebook/engine/runItems'

/** Blocks run by a value (`on=`): a request's answer, every message of a stream, what the block before gave. */
type Job = Parameters<QaApi['runCode']>[1]
type Sent = { ok: boolean; value?: unknown; sets?: Record<string, unknown>; emit?: [string, unknown]; error?: string }
/** What each code block gives, by its text (called with the values it sees). */
let code: Record<string, (ctx: Record<string, any>) => Sent | Promise<Sent>> = {}
let ran: string[] = []
let emitCb: (runId: string, b: EmitBatch) => void
let feedCb: (runId: string, n: FeedNews) => void
let http: (runId: string, by: { limited?: boolean } | undefined) => Promise<HttpRunResult>
let aborted: string[] = []
setRunApi({
  runLoad: async () => undefined,
  runSave: async () => undefined,
  httpLoad: async () => ({ items: [], vars: [] }),
  httpRun: (_r: unknown, _d: unknown, runId: string, by?: { limited?: boolean }) => http(runId, by),
  httpAbort: async (id: string) => void aborted.push(id),
  onHttpFeed: (cb: typeof feedCb) => ((feedCb = cb), () => undefined),
  onRunEmit: (cb: typeof emitCb) => ((emitCb = cb), () => undefined),
  runCodeStop: () => undefined,
  runCode: async (runId: string, job: Job) => {
    ran.push(job.code)
    const { emit, sets, ...r } = await code[job.code](job.ctx as Record<string, any>)
    if (emit) emitCb(runId, { seq: 1, parts: [{ name: emit[0], mode: 'append', value: emit[1] }] })
    return { logs: [], ms: 1, hasValue: r.value !== undefined, sets, emits: emit ? 1 : 0, ...r }
  },
} as unknown as Parameters<typeof setRunApi>[0])

const fence = (info: string, body: string) => `\`\`\`${info}\n${body}\n\`\`\`\n`
let seq = 0
const fresh = () => `react/n${++seq}.md`
const ctx = (path: string) => Object.fromEntries(Object.entries(noteRun(path).ctx).map(([k, v]) => [k, v.value])) as Record<string, any>
async function byHand(path: string, text: string, name: string): Promise<boolean> {
  const x = runItemNamed(text, name)!
  if (isLoopItem(x)) throw new Error('a loop')
  return runBlockAt(path, text, x)
}
const head: FeedHead = { kind: 'ws', status: 101, statusText: '', headers: [], url: 'wss://x', at: 1 }
const msg = (n: number, data: unknown, dir: 'in' | 'out' = 'in'): FeedMessage => ({ n, at: n, dir, text: JSON.stringify(data), size: 1 })
const ended = (messages: FeedMessage[]): HttpRunResult => ({ response: { ...head, body: '', time: 5, size: 1, feed: { kind: 'ws', messages, dropped: 0, ended: 'limit' } }, hasResult: false, logs: [], vars: {}, chain: [] })

beforeEach(() => {
  code = {}
  ran = []
  aborted = []
})

describe('a block run by a value (on=)', () => {
  it('read and written; out of «Выполнить всё» at the top, in a loop — as any block', () => {
    expect(parseInfo('js run on=ws,a,ws').on).toEqual(['ws', 'a'])
    expect(parseInfo('js run on=1x').on).toBeUndefined()
    expect(infoMd(parseInfo('js run on=ws,a name=x'))).toBe('js run name=x on=ws,a')
    expect(parseInfo(infoMd(parseInfo('http live name=ws'))).live).toBe(true)
    const text = fence('js run name=a', 'a') + fence('js run name=b on=a', 'b')
    expect(runItemsIn(text).map(itemName)).toEqual(['a'])
  })

  it('run by hand: the ones waiting for it, then for theirs; one of two sources — once, after both', async () => {
    const path = fresh()
    // (c is above b, and waits for a and b)
    const text = fence('js run name=a', 'a') + fence('js run name=c on=a,b', 'c') + fence('js run name=b on=a', 'b') + fence('js run name=off on=a skip', 'off')
    code = { a: () => ({ ok: true, value: 1, sets: { extra: 5 } }), b: (v) => ({ ok: true, value: v.a + 1 }), c: (v) => ({ ok: true, value: v.a + v.b }) }
    await byHand(path, text, 'a')
    expect(ran).toEqual(['a', 'b', 'c'])
    expect(ctx(path)).toMatchObject({ a: 1, b: 2, c: 3 })
  })

  it('a circle ends: a block runs once for a change', async () => {
    const path = fresh()
    const text = fence('js run name=a on=b', 'a') + fence('js run name=b on=a', 'b')
    code = { a: () => ({ ok: true, value: 1 }), b: () => ({ ok: true, value: 2 }) }
    await byHand(path, text, 'a')
    expect(ran).toEqual(['a', 'b'])
  })

  it('«Выполнить всё» waits for them before the next block; one failed — stops there', async () => {
    const text = fence('js run name=a', 'a') + fence('js run name=b on=a', 'b') + fence('js run name=z', 'z')
    code = { a: () => ({ ok: true, value: 1 }), b: async () => (await new Promise((r) => setTimeout(r, 10)), { ok: true, value: 2 }), z: (v) => ({ ok: true, value: v.b }) }
    const path = fresh()
    await runAll(path, text)
    expect(ran).toEqual(['a', 'b', 'z'])
    expect(ctx(path).z).toBe(2)
    code.b = () => ({ ok: false, error: 'нет' })
    ran = []
    await runAll(path, text)
    expect(ran).toEqual(['a', 'b'])
    expect(noteRun(path).all?.error).toBe('нет')
  })

  it('each message of a stream — a run of its own, in order, with that message; ours start nothing; emit() gathers all of it', async () => {
    const path = fresh()
    const text = fence('http name=ws', 'wss://x') + fence('js run name=p on=ws', 'p') + fence('js run on=p', 'q')
    const seen: unknown[] = []
    code = {
      p: async (v) => (await new Promise((r) => setTimeout(r, 3)), { ok: true, value: v.ws.message.data * 10, emit: ['all', v.ws.body.length] }),
      q: (v) => (seen.push(v.p), { ok: true }),
    }
    const list = [msg(1, 0, 'out'), msg(2, 1), msg(3, 2), msg(4, 3)]
    http = async (id, by) => {
      expect(by?.limited).toBe(true)
      feedCb(id, { head, messages: list.slice(0, 3) })
      await new Promise((r) => setTimeout(r, 5))
      // (the last one did not come on the way: it is in the answer)
      return ended(list)
    }
    await byHand(path, text, 'ws')
    expect(seen).toEqual([10, 20, 30])
    expect(ctx(path).all).toEqual([2, 3, 4])
    expect(ctx(path).ws.message.data).toBe(3)
    expect(ctx(path).ws.body).toHaveLength(4)
    // a new run gathers anew
    await byHand(path, text, 'ws')
    expect(ctx(path).all).toEqual([2, 3, 4])
  })

  it('a message a handler fails on does not stop the next ones; «Стоп» of the handler — it runs for none that wait', async () => {
    const path = fresh()
    const text = fence('http name=ws live', 'wss://x') + fence('js run name=p on=ws', 'p')
    const list = [msg(1, 1), msg(2, 2), msg(3, 3)]
    http = async (id, by) => (expect(by?.limited).toBe(false), feedCb(id, { head, messages: list }), ended(list))
    const seen: number[] = []
    code = { p: (v) => (seen.push(v.ws.message.data), v.ws.message.data === 1 ? { ok: false, error: 'x' } : { ok: true, value: 1 }) }
    await byHand(path, text, 'ws')
    expect(seen).toEqual([1, 2, 3])
    seen.length = 0
    code.p = (v) => (seen.push(v.ws.message.data), stopBlockAt(path, text, runItemNamed(text, 'p') as never), { ok: false, error: 'Остановлено' })
    await byHand(path, text, 'ws')
    expect(seen).toEqual([1])
  })

  it('«Стоп» of «Выполнить всё»: what waits starts nothing', async () => {
    const path = fresh()
    const text = fence('http name=ws', 'wss://x') + fence('js run name=p on=ws', 'p') + fence('js run name=z', 'z')
    const list = [msg(1, 1), msg(2, 2)]
    http = async (id) => (feedCb(id, { head, messages: list }), ended(list))
    code = { p: () => (stopRunAll(path), { ok: true, value: 1 }), z: () => ({ ok: true }) }
    await runAll(path, text)
    expect(ran).toEqual(['p'])
  })

  it('run again while its stream is open: the old connection is closed, its messages are no one’s', async () => {
    const path = fresh()
    const text = fence('http name=ws', 'wss://x') + fence('js run on=ws', 'p')
    code = { p: () => ({ ok: true }) }
    const ids: string[] = []
    let release!: () => void
    http = (id) => (ids.push(id), ids.length === 1 ? new Promise((r) => (release = () => r(ended([msg(1, 1)])))) : Promise.resolve(ended([])))
    const first = byHand(path, text, 'ws')
    await new Promise((r) => setTimeout(r, 5))
    await byHand(path, text, 'ws')
    expect(aborted).toEqual([ids[0]])
    release()
    await first
    expect(ran).toEqual([])
  })
})
afterEach(() => void (http = async () => ended([])))
