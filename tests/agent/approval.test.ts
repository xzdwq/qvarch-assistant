import { describe, expect, it } from 'vitest'
import { withApproval } from '../../src/main/agent/approval'
import { approvalSummary, type ApprovalAnswer, type ApprovalRequest } from '../../src/shared/agent/approval'
import type { McpTool } from '../../src/main/mcp'

function tool(name: string, over: Partial<McpTool> = {}): McpTool & { calls: number } {
  const t = { name, access: 'write' as const, description: '', inputSchema: {}, calls: 0, run: async () => `${name} сделан` }
  t.run = async () => (t.calls++, `${name} сделан`)
  return Object.assign(t, over)
}
function asker(answers: ApprovalAnswer[]) {
  const asked: ApprovalRequest[] = []
  const gone: string[] = []
  return { asked, gone, ask: async (r: ApprovalRequest) => (asked.push(r), answers.shift() ?? 'deny'), drop: (turn: string) => void gone.push(turn) }
}
const opts = (a: ReturnType<typeof asker>, signal = new AbortController().signal) => ({ turn: 't1', room: 'r1', agentName: 'ИИ', signal, ask: a.ask, drop: a.drop })

describe('agent: a risky step waits for its owner', () => {
  it('reading and writing go without asking', async () => {
    const a = asker([])
    const [r, w] = withApproval([tool('read', { access: 'read' }), tool('write')], opts(a))
    await r.run({})
    await w.run({})
    expect(a.asked).toHaveLength(0)
  })
  it('a risky one runs once allowed, and the owner was told what it is', async () => {
    const a = asker(['allow'])
    const t = tool('page_eval', { risk: 'risky' })
    const [w] = withApproval([t], opts(a))
    expect(await w.run({ js: 'document.title' })).toBe('page_eval сделан')
    expect(a.asked[0]).toMatchObject({ turn: 't1', room: 'r1', agentName: 'ИИ', tool: 'page_eval' })
    expect(a.asked[0].summary).toContain('document.title')
  })
  it('risky by its arguments (and what it changes) — asked; plain by them — not', async () => {
    const a = asker(['allow'])
    const t = tool('ext_put', { risk: async (args) => (args.background ? 'risky' : 'write') })
    const [w] = withApproval([t], opts(a))
    await w.run({ css: 'a{}' })
    expect(a.asked).toHaveLength(0)
    await w.run({ background: 'x' })
    expect(a.asked).toHaveLength(1)
    expect(t.calls).toBe(2)
  })
  it('a turn that may not ask (another person called it): a risky call refused, the owner not bothered', async () => {
    const a = asker(['allow'])
    const t = tool('ext_put', { risk: () => 'risky' })
    const [w] = withApproval([t], { ...opts(a), mayAsk: false })
    await expect(w.run({ background: 'x' })).rejects.toThrow('владельца')
    expect(a.asked).toHaveLength(0)
    expect(t.calls).toBe(0)
  })
  it('denied: not run, the agent told why', async () => {
    const a = asker(['deny'])
    const t = tool('cron_delete', { risk: 'risky' })
    const [w] = withApproval([t], opts(a))
    await expect(w.run({})).rejects.toThrow('Отклонено пользователем')
    expect(t.calls).toBe(0)
  })
  it('allowed to the end of the turn: the next risky steps are not asked', async () => {
    const a = asker(['allow-turn'])
    const [x, y] = withApproval([tool('x', { risk: 'risky' }), tool('y', { risk: 'risky' })], opts(a))
    await x.run({})
    await y.run({})
    expect(a.asked).toHaveLength(1)
  })
  it('risk by the arguments: asked only for the risky call', async () => {
    const a = asker(['allow'])
    const [e] = withApproval([tool('ext_put', { risk: (args) => (args.background ? 'risky' : 'write') })], opts(a))
    await e.run({ css: 'a{}' })
    expect(a.asked).toHaveLength(0)
    await e.run({ background: 'x()' })
    expect(a.asked).toHaveLength(1)
  })
  it('the turn stopped while it waits: not run, the card taken away', async () => {
    const ac = new AbortController()
    const a = { asked: [] as ApprovalRequest[], gone: [] as string[], ask: () => new Promise<ApprovalAnswer>(() => {}), drop: (t: string) => void a.gone.push(t) }
    const t = tool('x', { risk: 'risky' })
    const [w] = withApproval([t], { turn: 't1', room: 'r1', agentName: 'ИИ', signal: ac.signal, ask: a.ask, drop: a.drop })
    const p = w.run({})
    ac.abort()
    await expect(p).rejects.toThrow('Остановлено')
    expect(t.calls).toBe(0)
    expect(a.gone).toEqual(['t1'])
  })
})

describe('agent: what the owner is asked', () => {
  it('a short line of the arguments', () => {
    const s = approvalSummary('page_eval', { js: 'x'.repeat(1000) })
    expect(s.length).toBeLessThanOrEqual(200)
    expect(s.startsWith('page_eval')).toBe(true)
  })
})

describe('auto-approval of a chat', () => {
  it('on by default in every chat; off only where the person turned it off', async () => {
    const { autoApproves } = await import('../../src/shared/agent/approval')
    expect(autoApproves([], 'r1')).toBe(true)
    expect(autoApproves(['r2'], 'r1')).toBe(true)
    expect(autoApproves(['r1'], 'r1')).toBe(false)
  })
  it('switched: off goes into the list once, on takes it out', async () => {
    const { withAutoApprove } = await import('../../src/shared/agent/approval')
    expect(withAutoApprove([], 'r1', false)).toEqual(['r1'])
    expect(withAutoApprove(['r1'], 'r1', false)).toEqual(['r1'])
    expect(withAutoApprove(['r1', 'r2'], 'r1', true)).toEqual(['r2'])
  })
})
