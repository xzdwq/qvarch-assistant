import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnthropicSession } from '../../src/main/agent/sessions/anthropicSession'
import { TurnPlace } from '../../src/main/agent/turnPlace'
import type { McpTool } from '../../src/main/mcp'
import type { TurnRequest } from '../../src/shared/agent/turn'

type Block = { type: string; cache_control?: unknown }
type Sent = { tools?: Array<{ name: string; cache_control?: unknown }>; system: string | Block[]; messages: Array<{ role: string; content: string | Block[] }> }
const sent: Sent[] = []
/** The model's answers, in turn (no request leaves the test). */
let answers: unknown[] = []
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      create: async (p: Sent) => {
        sent.push(structuredClone(p))
        return answers.shift()
      },
    }
  },
}))
beforeEach(() => {
  sent.length = 0
  answers = []
})

const tool = (name: string, atHand = false): McpTool => ({ name, access: 'read', description: name, inputSchema: { type: 'object' }, atHand, run: async () => '' })
const uses = (id: string) => ({ stop_reason: 'tool_use', content: [{ type: 'text', text: 'смотрю' }, { type: 'tool_use', id, name: 'a', input: {} }] })
const done = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'готово' }] }
const marksOf = (p: Sent): string[] => [
  ...(p.tools ?? []).filter((t) => t.cache_control).map((t) => `tool:${t.name}`),
  ...(Array.isArray(p.system) ? p.system.filter((b) => b.cache_control).map(() => 'system') : []),
  ...p.messages.flatMap((m, i) => (Array.isArray(m.content) ? m.content.filter((b) => b.cache_control).map((b) => `${i}:${m.role}:${b.type}`) : [])),
]
const plain = (x: unknown): string => JSON.stringify(x, (k, v: unknown) => (k === 'cache_control' ? undefined : v))
const signal = new AbortController().signal

describe('a conversation with Claude: what is kept by the provider between steps', () => {
  it('the tools, the rules, the talk so far are marked; the talk is only added to', async () => {
    const place = new TurnPlace({ caller: 'owner', surface: 'doc' } as TurnRequest, async () => ({}) as never)
    const toolsNow = place.toolsNow([tool('late'), tool('a', true), tool('early'), tool('b', true)])
    const s = new AnthropicSession({ key: 'k', model: 'm', system: 'правила', prompt: 'вопрос', tools: [] })
    answers = [uses('1'), uses('2'), done]
    s.useTools(toolsNow())
    await s.step(signal)
    s.answer([{ id: '1', text: 'раз' }])
    s.useTools(toolsNow())
    await s.step(signal)
    // two tools loaded: after the ones at hand, in the order they were loaded
    place.loaded.add('early')
    place.loaded.add('late')
    s.answer([{ id: '2', text: 'два' }, { id: '3', text: 'три' }])
    s.useTools(toolsNow())
    await s.step(signal)

    expect(marksOf(sent[0])).toEqual(['tool:b', 'system', '0:user:text'])
    expect(marksOf(sent[1])).toEqual(['tool:b', 'system', '2:user:tool_result'])
    expect(marksOf(sent[2])).toEqual(['tool:b', 'system', '4:user:tool_result'])
    expect(sent[2].tools!.map((t) => t.name)).toEqual(['a', 'b', 'early', 'late'])
    for (let i = 1; i < sent.length; i++) {
      const [was, now] = [sent[i - 1], sent[i]]
      expect(plain(now.tools!.slice(0, was.tools!.length))).toBe(plain(was.tools))
      expect(plain(now.system)).toBe(plain(was.system))
      // (the marks moved, the words before did not)
      expect(plain(now.messages.slice(1, was.messages.length))).toBe(plain(was.messages.slice(1)))
    }
    expect(sent.every((p) => marksOf(p).length <= 4)).toBe(true)
  })
  it('a session of one step (no tools) goes as it is', async () => {
    answers = [done]
    await new AnthropicSession({ key: 'k', model: 'm', system: 's', prompt: 'p', tools: [] }).step(signal)
    expect(sent[0]).toMatchObject({ system: 's', messages: [{ role: 'user', content: 'p' }] })
    expect(marksOf(sent[0])).toEqual([])
  })
})
