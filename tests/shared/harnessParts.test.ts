import { describe, expect, it } from 'vitest'
import { DEFAULT_HARNESS, DEFAULT_HARNESS_LIMITS } from '../../src/shared/agent/harness/constants'
import { advance } from '../../src/shared/agent/harness/machine'
import { milestoneOf } from '../../src/shared/agent/harness/milestones'
import { newRun } from '../../src/shared/agent/harness/model'
import { cleanHarnessSettings, isHarnessRun } from '../../src/shared/agent/harness/settings'
import { HarnessTurn } from '../../src/main/agent/harnessTools'
import { buildPack } from '../../src/shared/agent/contextPack'
import { standingResult } from '../../src/shared/agent/harness/reuse'

const run0 = (confirmPlan: boolean) => newRun({ id: 'h', room: 'r', agent: 'a', agentName: 'ИИ', profile: 'p', reviewer: '', goal: 'Цель', limits: DEFAULT_HARNESS_LIMITS, confirmPlan }, 0)
const plan = { steps: ['Шаг'], criteria: [{ text: 'Сохраняется', check: { path: 'T.md', block: 'save' } }] }

describe('harness in the chat', () => {
  it('tells the chat the plan (asking for «Начать» when it waits) and the end — nothing else', () => {
    const before = run0(true)
    const planned = advance(before, { kind: 'turn', harness: { plan } }, 1).run
    const said = milestoneOf(before, planned)
    expect(said).toContain('1. Шаг')
    expect(said).toContain('проверка «save»')
    expect(said).toContain('«Начать»')
    const started = advance(planned, { kind: 'confirm' }, 2).run
    expect(milestoneOf(planned, started)).toBeUndefined()
    const stopped = advance(started, { kind: 'stop' }, 3).run
    expect(milestoneOf(started, stopped)).toContain('Остановлено')
  })
  it('keeps the settings within reason', () => {
    expect(cleanHarnessSettings(undefined)).toEqual(DEFAULT_HARNESS)
    const s = cleanHarnessSettings({ rulesNote: ' Правила.md ', limits: { iterations: 0, minutes: 'x', sameFailure: 99 }, confirmPlan: false, reviewer: 'p2' })
    expect(s).toMatchObject({ confirmPlan: false, reviewer: 'p2', limits: { iterations: 1, minutes: 60, sameFailure: 20 } })
    expect(isHarnessRun(run0(false))).toBe(true)
    expect(isHarnessRun({ id: 'x' })).toBe(false)
  })
})

describe('a check not run again for nothing', () => {
  const c = (id: number, block: string, result?: { ok: boolean }, ranOn?: string) => ({ id, text: 't', check: { path: 'T.md', block }, ...(result ? { result: { ...result, at: 1 } } : {}), ...(ranOn ? { ranOn } : {}) })
  it('a block run and unchanged stands, passed or not — for any criterion on it; changed or before the work — runs', () => {
    const list = [c(1, 'search', { ok: true }, 'B1'), c(2, 'search'), c(3, 'other', { ok: false }, 'X')]
    expect(standingResult(list[1], list, 'B1', false)?.ok).toBe(true)
    expect(standingResult(list[0], list, 'B2', false)).toBeUndefined()
    // (the same block on the same site: the same red — not run again for nothing)
    expect(standingResult(list[2], list, 'X', false)?.ok).toBe(false)
    expect(standingResult(list[0], list, 'B1', true)).toBeUndefined()
  })
})

describe('harness turn in main', () => {
  it('keeps what its tools were called with; a wrong call is said back', async () => {
    const t = new HarnessTurn([])
    const byName = (n: string) => t.tools().find((x) => x.name === n)!
    const [planTool, reportTool] = [byName('harness_plan'), byName('harness_report')]
    await expect(planTool.run({ steps: [] })).rejects.toThrow(/шаг/)
    await planTool.run({ steps: ['a'], criteria: ['b'] })
    await reportTool.run({ state: 'check', note: 'готово', step: 1 })
    expect(t.ended('Текст')).toEqual({ text: 'Текст', harness: { plan: { steps: ['a'], criteria: [{ text: 'b' }], guides: { work: [], check: [] } }, report: { state: 'check', note: 'готово', step: 1 } } })
  })
  it('reads the block at the end of the text when no tool was called', () => {
    const r = new HarnessTurn([]).ended('Сделал.\n```harness\n{"state":"done","note":"всё"}\n```')
    expect(r).toEqual({ text: 'Сделал.', harness: { report: { state: 'done', note: 'всё' } } })
  })
  it('puts the harness after the owner instructions', () => {
    const p = buildPack({ agentName: 'ИИ', owner: 'Я', instructions: 'Кратко', links: [], folder: [], messages: [{ name: 'Harness', text: 'продолжай' }], question: 0, budget: 50_000, access: 'lazy', harness: { mode: 'work', text: '<run>\nX\n</run>', workRules: false } })
    expect(p.system).toContain('<owner-instructions>\nКратко\n</owner-instructions>')
    expect(p.system.indexOf('<owner-instructions>')).toBeLessThan(p.system.indexOf('<harness mode="work">\n<run>'))
    // (the protocol is rules of the turn's mode: a work turn — no planning rules, the report and the tools to end it)
    expect(p.system).toContain('<harness-protocol>\n<r id="hr.loop">')
    expect(p.system).toContain('<r id="hr.report">')
    expect(p.system).toContain('<r id="hr.send">')
    expect(p.system).not.toContain('<r id="hr.plan">')
    expect(p.system).not.toContain('<r id="hr.work-rules">')
  })
  it('a harness turn in the app’s chat: the catalog once — its own, in the plan only', () => {
    const base = { agentName: 'ИИ', owner: 'Я', instructions: '', links: [], folder: [], messages: [{ name: 'Harness', text: 'план' }], question: 0, budget: 50_000, access: 'all' as const, surface: 'app' as const, guides: '- testing — T' }
    const plan = buildPack({ ...base, harness: { mode: 'plan', text: '<guides>\n- testing — T\n</guides>', workRules: true } })
    expect(plan.system.split('<guides>').length - 1).toBe(1)
    expect(plan.system).not.toContain('<r id="app.guides">')
    expect(plan.system).toContain('<r id="hr.work-rules">')
    expect(buildPack(base).system).toContain('<r id="app.guides">')
  })
  it('an agent without the app’s tools ends its turn with the block, not the tools', () => {
    const p = buildPack({ agentName: 'ИИ', owner: 'Я', instructions: '', links: [], folder: [], messages: [{ name: 'Harness', text: 'план' }], question: 0, budget: 50_000, access: 'none', harness: { mode: 'plan', text: '<run>\nX\n</run>', workRules: false } })
    expect(p.system).toContain('<r id="hr.send-text">')
    expect(p.system).not.toContain('harness_plan')
  })
})
