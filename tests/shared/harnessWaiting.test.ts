import { describe, expect, it } from 'vitest'
import { DEFAULT_HARNESS_LIMITS, REVIEWER_SELF } from '../../src/shared/agent/harness/constants'
import { advance, type HarnessEvent } from '../../src/shared/agent/harness/machine'
import { newRun, type CheckResult } from '../../src/shared/agent/harness/model'
import { milestoneOf } from '../../src/shared/agent/harness/milestones'
import { standingResult } from '../../src/shared/agent/harness/reuse'

const T0 = 1_800_000_000_000
const start = () => newRun({ id: 'h', room: 'r', agent: 'a', agentName: 'ИИ', profile: 'p', reviewer: REVIEWER_SELF, goal: 'Логи', limits: DEFAULT_HARNESS_LIMITS, confirmPlan: false }, T0)
const plan = { steps: ['Логи'], criteria: [{ text: 'Логи читаются', check: { path: 'T.md', block: 'logs' }, step: 1 }] }
const checked = (r: CheckResult, body = 'B'): HarnessEvent => ({ kind: 'checked', results: new Map([[1, r]]), bodies: new Map([[1, body]]) })

describe('a check whose block waits for a person', () => {
  const asked = 'Оболочка «logs» — [sudo] password for me:'
  /** The run at its first step's check, its block passed once already. */
  function checking() {
    let run = advance(start(), { kind: 'turn', harness: { plan } }, T0 + 1).run
    expect(run.phase).toBe('baseline')
    run = advance(run, checked({ ok: false, at: T0 + 2, error: 'нет блока', missing: true }), T0 + 2).run
    run = advance(run, { kind: 'turn', harness: { report: { state: 'check', note: 'блок готов' } } }, T0 + 3).run
    expect(run.phase).toBe('check')
    return run
  }
  it('the run is told (the block, what it asked) and keeps checking — no «нужен человек», nothing started', () => {
    const m = advance(checking(), { kind: 'input', what: asked }, T0 + 4)
    expect(m.run.phase).toBe('check')
    expect(m.next).toEqual({ kind: 'none' })
    expect(m.run.awaiting).toBe(asked)
    expect(m.run.question).toBeUndefined()
    expect(milestoneOf(checking(), m.run)).toMatch(/\[sudo\] password for me:.*в поле блока.*продолжится сама/)
  })
  it('the block ended once the person typed: its result is the check’s, kept — the final check does not run it again', () => {
    let run = advance(checking(), { kind: 'input', what: asked }, T0 + 4).run
    run = advance(run, { kind: 'input' }, T0 + 5).run
    expect(run.awaiting).toBeUndefined()
    const m = advance(run, checked({ ok: true, at: T0 + 6 }, 'B'), T0 + 6)
    expect(m.run.criteria[0].result?.ok).toBe(true)
    expect(m.run.criteria[0].ranOn).toBe('B')
    expect(standingResult(m.run.criteria[0], m.run.criteria, 'B', false)?.ok).toBe(true)
  })
  it('the checks ended (or the run stopped) while it waited — nothing left waiting', () => {
    const run = advance(checking(), { kind: 'input', what: asked }, T0 + 4).run
    expect(advance(run, checked({ ok: false, at: T0 + 5, error: 'Остановлено' }), T0 + 5).run.awaiting).toBeUndefined()
    expect(advance(run, { kind: 'stop' }, T0 + 5).run.awaiting).toBeUndefined()
  })
  it('outside checks it changes nothing', () => {
    const run = advance(start(), { kind: 'turn', harness: { plan } }, T0 + 1).run
    const working = advance(run, checked({ ok: false, at: T0 + 2, error: 'нет блока', missing: true }), T0 + 2).run
    expect(working.phase).toBe('work')
    expect(advance(working, { kind: 'input', what: asked }, T0 + 3).run).toBe(working)
  })
})

describe('a check whose block had to ask a person with no terminal (sudo -n)', () => {
  const blind = (): CheckResult => ({ ok: false, at: T0 + 5, error: 'Код выхода 1: sudo: a password is required', noTerminal: 'Оболочка «logs»' })
  /** The run at its first step's check. */
  function checking() {
    let run = advance(start(), { kind: 'turn', harness: { plan } }, T0 + 1).run
    run = advance(run, checked({ ok: false, at: T0 + 2, error: 'нет блока', missing: true }), T0 + 2).run
    expect(run.phase).toBe('work')
    run = advance(run, { kind: 'turn', harness: { report: { state: 'check', note: 'блок готов' } } }, T0 + 3).run
    expect(run.phase).toBe('check')
    return run
  }
  it('never a fix turn around it: the person is asked; «Продолжить» — the fix (a terminal for the block) goes on', () => {
    const m = advance(checking(), checked(blind()), T0 + 5)
    expect(m.run.phase).toBe('help')
    expect(m.next).toEqual({ kind: 'wait' })
    expect(m.run.question).toMatch(/Оболочка «logs».*без терминала.*tty/)
    expect(m.run.fix).toMatch(/sudo: a password is required/)
    const r = advance(m.run, { kind: 'resume' }, T0 + 6)
    expect(r.run.phase).toBe('work')
    expect(r.next).toEqual({ kind: 'turn', mode: 'fix' })
  })
  it('the person answering in the chat goes on the same way', () => {
    const m = advance(checking(), checked(blind()), T0 + 5)
    const r = advance(m.run, { kind: 'hint', text: 'включи терминал' }, T0 + 6)
    expect(r.next).toEqual({ kind: 'turn', mode: 'fix' })
  })
})
