import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnthropicSession } from '../../src/main/agent/sessions/anthropicSession'
import { harnessTurn } from '../../src/main/agent/sessions/harnessSession'
import { OpenAiSession } from '../../src/main/agent/sessions/openaiSession'
import type { ModelTrace } from '../../src/shared/agent/agentLoop'
import { THINK_NOT_TAKEN, THINK_OR_TOOLS } from '../../src/shared/agent/thought'

const signal = new AbortController().signal
const tools = [{ name: 'a', description: 'a', schema: { type: 'object' } }]
type Body = Record<string, unknown>

// ---------- Messages API (no request leaves the test) ----------
const sent: Body[] = []
let anthropic: (p: Body) => unknown = () => undefined
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      create: async (p: Body) => {
        sent.push(structuredClone(p))
        return anthropic(p)
      },
    }
  },
}))
beforeEach(() => void (sent.length = 0))

const refusal = () => Object.assign(new Error('"thinking.type.disabled" is not supported for this model'), { status: 400 })
describe('reasoning over the Messages API', () => {
  it('its summary read; its blocks go back to the model as they came', async () => {
    const content = [{ type: 'thinking', thinking: 'думаю', signature: 's' }, { type: 'text', text: 'ищу' }, { type: 'tool_use', id: '1', name: 'a', input: {} }]
    anthropic = () => ({ stop_reason: 'tool_use', content })
    const s = new AnthropicSession({ key: 'k', model: 'm', system: 's', prompt: 'p', tools, think: { json: { thinking: { type: 'adaptive', display: 'summarized' }, model: 'x' }, own: true } })
    expect(await s.step(signal)).toMatchObject({ thought: 'думаю', text: 'ищу' })
    s.answer([{ id: '1', text: 'x' }])
    await s.step(signal)
    expect(sent[0]).toMatchObject({ model: 'm', max_tokens: 16000, thinking: { type: 'adaptive', display: 'summarized' } })
    expect((sent[1].messages as Array<{ content: unknown }>)[1].content).toEqual(content)
  })
  it('the ready setting refused — asked again without it, said so; the person’s own — the error as it is', async () => {
    anthropic = (p) => {
      if (p.thinking) throw refusal()
      return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ок' }] }
    }
    const o = { key: 'k', model: 'm', system: 's', prompt: 'p', tools: [] }
    const ready = new AnthropicSession({ ...o, think: { json: { thinking: { type: 'disabled' } }, own: false } })
    expect((await ready.step(signal)).text).toBe('ок')
    expect(ready.thinkNote).toBe(THINK_NOT_TAKEN)
    await expect(new AnthropicSession({ ...o, think: { json: { thinking: { type: 'disabled' } }, own: true } }).step(signal)).rejects.toThrow('not supported')
  })
})

// ---------- Chat Completions ----------
let server: Server | undefined
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())))
/** A server answering by `reply` (an error's text, or the message), what it was asked kept. */
async function serve(reply: (b: Body) => { error: string } | { message: Body }): Promise<{ baseUrl: string; asked: Body[] }> {
  const asked: Body[] = []
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      const b = JSON.parse(body) as Body
      asked.push(b)
      const r = reply(b)
      res.writeHead('error' in r ? 400 : 200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify('error' in r ? { error: { message: r.error } } : { choices: [{ message: r.message }] }))
    })
  })
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()))
  return { baseUrl: `http://127.0.0.1:${(server!.address() as AddressInfo).port}/v1`, asked }
}
const ok = { message: { role: 'assistant', content: 'ок' } }
const quiet = { reasoning_effort: 'none' }

describe('reasoning over Chat Completions', () => {
  it('its fields added to the request, never over the chat’s own', async () => {
    const { baseUrl, asked } = await serve(() => ok)
    await new OpenAiSession({ baseUrl, model: 'm', system: 's', prompt: 'p', tools, think: { json: { reasoning_effort: 'high', model: 'x' }, own: true } }).step(signal)
    expect(asked[0]).toMatchObject({ model: 'm', reasoning_effort: 'high' })
  })
  it('a model that reasons only without tools: keeps the tools, the reasoning off — set by us or by the model itself', async () => {
    for (const think of [{ json: { reasoning_effort: 'medium' }, own: false }, undefined]) {
      const { baseUrl, asked } = await serve((b) => (b.tools && b.reasoning_effort !== 'none' ? { error: 'Function tools with reasoning_effort are not supported for m in /v1/chat/completions' } : ok))
      const s = new OpenAiSession({ baseUrl, model: 'm', system: 's', prompt: 'p', tools, think, quiet })
      expect((await s.step(signal)).text).toBe('ок')
      expect(s.toolless).toBe(false)
      expect(s.thinkNote).toBe(THINK_OR_TOOLS)
      expect(asked.at(-1)).toMatchObject({ reasoning_effort: 'none', tools: expect.any(Array) })
      server!.close()
    }
  })
  it('a model that does not reason: asked again without the setting; the tools stay', async () => {
    const { baseUrl, asked } = await serve((b) => (b.reasoning_effort ? { error: '"m" does not support thinking' } : ok))
    const s = new OpenAiSession({ baseUrl, model: 'm', system: 's', prompt: 'p', tools, think: { json: { reasoning_effort: 'medium' }, own: false }, quiet })
    await s.step(signal)
    expect(s.thinkNote).toBe(THINK_NOT_TAKEN)
    expect(asked).toHaveLength(2)
    expect(asked[1].tools).toBeDefined()
  })
  it('the person’s own JSON refused — the error said, nothing changed behind their back', async () => {
    const { baseUrl, asked } = await serve(() => ({ error: 'Function tools with reasoning_effort are not supported' }))
    const s = new OpenAiSession({ baseUrl, model: 'm', system: 's', prompt: 'p', tools, think: { json: { reasoning_effort: 'x' }, own: true }, quiet })
    await expect(s.step(signal)).rejects.toThrow('reasoning_effort')
    expect(asked).toHaveLength(1)
  })
  it('a model with neither reasoning nor tools still answers', async () => {
    const { baseUrl } = await serve((b) => (b.reasoning_effort ? { error: 'does not support thinking' } : b.tools ? { error: 'm does not support tools' } : ok))
    const s = new OpenAiSession({ baseUrl, model: 'm', system: 's', prompt: 'p', tools, think: { json: { reasoning_effort: 'medium' }, own: false }, quiet })
    expect((await s.step(signal)).text).toBe('ок')
    expect(s.toolless).toBe(true)
  })
})

describe('a harness’s reasoning', () => {
  it('told apart from its answer, before its tool and at the end; its tool told as it begins', async () => {
    const piece = (delta: Body) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`
    const tool = (status: string) => `event: h.tool\ndata: ${JSON.stringify({ tool: 'web', id: '1', status })}\n\n`
    server = createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      res.end([piece({ reasoning_content: 'ду' }), piece({ reasoning_content: 'маю' }), piece({ content: 'Ищу. ' }), tool('started'), tool('completed'), piece({ content: 'Итог' }), 'data: [DONE]\n\n'].join(''))
    })
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()))
    const got: ModelTrace[] = []
    const keys: Array<string | undefined> = []
    const out = await harnessTurn({
      baseUrl: `http://127.0.0.1:${(server!.address() as AddressInfo).port}/v1`,
      headers: {},
      system: 's',
      prompt: 'p',
      sessionId: 'x',
      toolEvent: 'h.tool',
      signal,
      onTool: (t) => keys.push(t.key),
      onToolBegun: (t) => keys.push(t.key),
      onModel: (m) => got.push(m),
    })
    expect(out).toEqual({ text: 'Ищу. Итог' })
    expect(got.map(({ ms: _ms, ...m }) => m)).toEqual([{ thought: 'думаю', text: 'Ищу.', calls: 1 }, { text: 'Итог', calls: 0 }])
    expect(keys).toEqual(['0', '0'])
  })
})
