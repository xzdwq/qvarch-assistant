import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { FromWorker, ToWorker } from '../../src/shared/extensions/workerProtocol'

/** The background's process with its port played by the test. */
const said: FromWorker[] = []
let hear: (m: ToWorker) => void
const last = <K extends FromWorker['type']>(type: K) => said.filter((m): m is Extract<FromWorker, { type: K }> => m.type === type).at(-1)
const until = <T>(fn: () => T | undefined) => vi.waitFor(() => { const v = fn(); if (v === undefined) throw new Error('not yet'); return v })

beforeAll(async () => {
  Object.assign(process, { parentPort: { postMessage: (m: FromWorker) => void said.push(m), on: (_t: string, fn: (e: { data: ToWorker }) => void) => (hear = (data) => fn({ data })) } })
  await import('../../src/main/runner/extWorker')
  const code = `
    ext.onAsk(async (msg, from) => ({ got: msg, on: from.tabId, made: await ext.app.work.add({ minutes: msg }) }))
    ext.traffic.onDone({ urls: 'app.test' }, (r) => { console.log('done ' + r.body); throw new Error('its own') })
    console.log(typeof ext.app.work.add, typeof ext.app.nope)`
  hear({ type: 'start', ext: { id: 'x', name: 'n', code }, storage: {}, app: { work: ['add'] } })
  await until(() => last('ready'))
})

describe('the background’s process', () => {
  it('has the app’s methods it was told of', () => {
    expect(said.some((m) => m.type === 'log' && m.text === 'function undefined')).toBe(true)
  })
  it('a page’s question answered, an app’s method called on the way', async () => {
    hear({ type: 'ask', callId: 7, msg: 30, from: { tabId: 't1', url: 'https://app.test' } })
    const call = await until(() => last('app'))
    expect(call).toMatchObject({ area: 'work', method: 'add', args: [{ minutes: 30 }] })
    hear({ type: 'answer', askId: call.askId, value: { id: 'e1' } })
    expect(await until(() => last('callDone'))).toEqual({ type: 'callDone', callId: 7, value: { got: 30, on: 't1', made: { id: 'e1' } } })
  })
  it('the app’s refusal is an error of the code', async () => {
    hear({ type: 'ask', callId: 8, msg: 1, from: { tabId: 't1', url: '' } })
    const call = await until(() => { const c = last('app'); return c && (c.args[0] as { minutes: number }).minutes === 1 ? c : undefined })
    hear({ type: 'answer', askId: call.askId, error: 'нет доступа' })
    expect(await until(() => { const d = last('callDone'); return d?.callId === 8 ? d : undefined })).toMatchObject({ error: 'нет доступа' })
  })
  it('a request done: told; its error goes into the console only', async () => {
    const h = last('handlers')!.list[0]
    expect(h.stage).toBe('done')
    hear({ type: 'done', handler: h.id, info: { id: 1, url: 'https://app.test/', method: 'POST', type: 'xhr', body: 'b' } })
    await until(() => said.find((m) => m.type === 'log' && m.text === 'done b'))
    await until(() => said.find((m) => m.type === 'log' && m.level === 'error' && m.text.includes('its own')))
  })
})
