import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HistoryCompact } from '../../src/main/agent/historyCompact'
import type { ModelSession } from '../../src/shared/agent/agentLoop'
import type { PackMessage } from '../../src/shared/agent/contextPack'

const msgs = (n: number, size = 2000): PackMessage[] => Array.from({ length: n }, (_, i) => ({ name: i % 2 ? 'ИИ' : 'Анна', text: `${i}:`.padEnd(size, 'x'), seq: i + 1 }))
/** A model that answers each call with the given words, the prompts it got kept. */
function model(answer: string | Error) {
  const prompts: string[] = []
  const session = (_s: string, prompt: string): ModelSession => ({
    step: async () => {
      prompts.push(prompt)
      if (answer instanceof Error) throw answer
      return { text: answer, calls: [] }
    },
    answer: () => undefined,
  })
  return { prompts, session }
}

describe('HistoryCompact', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'compact-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const signal = new AbortController().signal

  it('a short discussion is given as it is, the model not called', async () => {
    const m = model('сводка')
    const out = await new HistoryCompact(dir).talk('r:a', msgs(10), 9, 100_000, m.session, signal)
    expect(out).toEqual({ messages: msgs(10), question: 9 })
    expect(m.prompts).toHaveLength(0)
  })

  it('a long one: summed up, the latest and the question given after the summary', async () => {
    const m = model('## Цель\nпроверить')
    const all = msgs(60)
    const out = await new HistoryCompact(dir).talk('r:a', all, 59, 50_000, m.session, signal)
    expect(out.summary).toBe('## Цель\nпроверить')
    expect(out.messages).toEqual(all.slice(47))
    expect(out.question).toBe(12)
  })

  it('the summary kept: the next turn folds only what came after it', async () => {
    const c = new HistoryCompact(dir)
    await c.talk('r:a', msgs(60), 59, 50_000, model('первая').session, signal)
    const second = model('вторая')
    const out = await c.talk('r:a', msgs(62), 61, 100_000, second.session, signal)
    expect(second.prompts).toHaveLength(0)
    expect(out.summary).toBe('первая')
    expect(out.messages[0].seq).toBe(48)
    expect(out.messages[out.question].seq).toBe(62)
  })

  it('a model that fails: the history given whole, the turn goes on', async () => {
    const out = await new HistoryCompact(dir).talk('r:a', msgs(60), 59, 50_000, model(new Error('сеть')).session, signal)
    expect(out.summary).toBeUndefined()
    expect(out.messages).toHaveLength(60)
  })
})
