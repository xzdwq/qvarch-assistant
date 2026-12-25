import { describe, expect, it } from 'vitest'
import { nextWorkOrb, WORK_ORBS, workOrbPhase, type WorkOrbPhase } from '../../src/shared/agent/workOrb'

const PHASES = Object.keys(WORK_ORBS) as WorkOrbPhase[]

describe('workOrbPhase', () => {
  it('follows what the agent does; the person needed outweighs the tool', () => {
    expect(workOrbPhase({})).toBe('think')
    expect(workOrbPhase({ tool: 'x' })).toBe('tool')
    expect(workOrbPhase({ tool: 'x', waiting: true })).toBe('wait')
  })
})

describe('nextWorkOrb', () => {
  it.each(PHASES)('%s: always one of its set, never the one shown now', (phase) => {
    for (const now of WORK_ORBS[phase].states)
      for (const random of [0, 0.3, 0.7, 0.999, 1]) {
        const next = nextWorkOrb(phase, now, random)
        expect(WORK_ORBS[phase].states).toContain(next)
        expect(next).not.toBe(now)
      }
  })
  it('chance reaches the whole set', () => {
    const seen = new Set([0, 0.3, 0.6, 0.9].map((r) => nextWorkOrb('think', undefined, r)))
    expect(seen.size).toBe(WORK_ORBS.think.states.length)
  })
  it('another phase brings another animation', () => {
    expect(WORK_ORBS.tool.states).toContain(nextWorkOrb('tool', 'solving', 0))
  })
})
