import { describe, expect, it } from 'vitest'
import { harnessDocSignals, isHarnessGoing } from '../../src/shared/agent/harness/docSignals'
import type { HarnessRun } from '../../src/shared/agent/harness/model'

type R = Pick<HarnessRun, 'doc' | 'phase' | 'startedAt'>
const run = (doc: string | undefined, phase: HarnessRun['phase'], startedAt: number): R => ({ doc, phase, startedAt })

describe('what a note shows of its harness runs', () => {
  it('waiting for the person (plan, question) — human; going on — work; ended — nothing', () => {
    const m = harnessDocSignals([run('a.md', 'help', 1), run('b.md', 'confirm', 1), run('c.md', 'check', 1), run('d.md', 'done', 1), run('e.md', 'stopped', 1)])
    expect(Object.fromEntries(m)).toEqual({ 'a.md': 'human', 'b.md': 'human', 'c.md': 'work' })
  })
  it('an older run of the note (its chat replaced) left waiting says nothing once a newer one started', () => {
    expect(harnessDocSignals([run('n.md', 'help', 1), run('n.md', 'work', 2)]).get('n.md')).toBe('work')
    expect(harnessDocSignals([run('n.md', 'work', 2), run('n.md', 'help', 1)]).get('n.md')).toBe('work')
    expect(harnessDocSignals([run('n.md', 'help', 1), run('n.md', 'done', 2)]).has('n.md')).toBe(false)
  })
  it('a newer run waiting for the person is shown over an older one going on', () => {
    expect(harnessDocSignals([run('n.md', 'work', 1), run('n.md', 'help', 2)]).get('n.md')).toBe('human')
  })
  it('a run with no note yet — nothing', () => {
    expect(harnessDocSignals([run(undefined, 'help', 1)]).size).toBe(0)
  })
  it('going on: not ended, not a plan waiting for «Начать»', () => {
    expect(isHarnessGoing({ phase: 'work' })).toBe(true)
    expect(isHarnessGoing({ phase: 'confirm' })).toBe(false)
    expect(isHarnessGoing({ phase: 'help' })).toBe(false)
  })
})
