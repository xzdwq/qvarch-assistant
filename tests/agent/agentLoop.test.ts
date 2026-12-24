import { describe, expect, it } from 'vitest'
import { runAgentLoop, type ModelSession, type ModelStep, type ToolResult } from '../../src/shared/agent/agentLoop'

/** A model that calls a tool for a number of steps, then answers; what it was told back kept. */
function fakeSession(steps: ModelStep[]): ModelSession & { told: ToolResult[][] } {
  const told: ToolResult[][] = []
  let i = 0
  return {
    told,
    step: async () => steps[i++] ?? { text: 'готово', calls: [] },
    answer: (r) => void told.push(r),
  }
}
const call = (id: string) => ({ id, name: 't', input: {} })

describe('agent loop: the tools of each step', () => {
  it('a session that takes them is given the set of each step anew', async () => {
    const s = fakeSession([{ text: '', calls: [call('a')] }])
    const given: string[][] = []
    const spec = (name: string) => ({ name, description: '', schema: {} })
    let n = 0
    await runAgentLoop({ session: { ...s, useTools: (t) => void given.push(t.map((x) => x.name)) }, callTool: async () => 'ok', signal: new AbortController().signal, toolsNow: () => (n++ ? [spec('a'), spec('b')] : [spec('a')]) })
    expect(given).toEqual([['a'], ['a', 'b']])
  })
})

describe('agent loop: stopped', () => {
  it('the call going on is not waited for, the calls left are not made', async () => {
    const s = fakeSession([{ text: 'смотрю', calls: [call('a'), call('b')] }])
    const ac = new AbortController()
    const made: string[] = []
    const out = await runAgentLoop({
      session: s,
      signal: ac.signal,
      callTool: (c) => {
        made.push(c.id)
        ac.abort()
        return new Promise<string>(() => undefined)
      },
    })
    expect(made).toEqual(['a'])
    expect(out).toMatchObject({ text: 'смотрю', note: 'Остановлено' })
    expect(s.told).toEqual([])
  })
})

describe('agent loop: stopped while the model thinks', () => {
  it('what it had said before stays; an error of its own is still an error', async () => {
    const ac = new AbortController()
    const first: ModelStep = { text: 'нашёл три места', calls: [call('a')] }
    const session = (second: () => Promise<ModelStep>): ModelSession => {
      let i = 0
      return { step: () => (i++ ? second() : Promise.resolve(first)), answer: () => undefined }
    }
    const stopped = await runAgentLoop({ session: session(async () => (ac.abort(), Promise.reject(new Error('aborted')))), signal: ac.signal, callTool: async () => 'ok' })
    expect(stopped).toMatchObject({ text: 'нашёл три места', note: 'Остановлено' })
    await expect(runAgentLoop({ session: session(() => Promise.reject(new Error('сеть'))), signal: new AbortController().signal, callTool: async () => 'ok' })).rejects.toThrow('сеть')
  })
})

describe('agent loop: told anew before each answer', () => {
  it("adds what is new to the step's last result; nothing new — the results as they are", async () => {
    const s = fakeSession([
      { text: '', calls: [call('a'), call('b')] },
      { text: '', calls: [call('c')] },
    ])
    const news = ['<app-context>Браузер</app-context>', undefined]
    let asked = 0
    await runAgentLoop({ session: s, callTool: async (c) => `ok ${c.id}`, signal: new AbortController().signal, beforeAnswer: async () => news[asked++] })
    expect(s.told[0][0].text).toBe('ok a')
    expect(s.told[0][1].text).toBe('ok b\n\n<app-context>Браузер</app-context>')
    expect(s.told[1][0].text).toBe('ok c')
    expect(asked).toBe(2)
  })
  it('is not asked when the model answers in words', async () => {
    const s = fakeSession([])
    let asked = 0
    const out = await runAgentLoop({ session: s, callTool: async () => '', signal: new AbortController().signal, beforeAnswer: async () => void asked++ as undefined })
    expect(out.text).toBe('готово')
    expect(asked).toBe(0)
  })
})
