import type { AgentWorking } from './steer'

/**
 * The orb on the chat's send button while an agent works: what the agent does picks the set of animations, chance picks
 * one of the set; a long step goes on through its set, so the same one never turns for long.
 */
export type WorkOrbPhase = 'think' | 'tool' | 'wait'
export interface WorkOrbSet {
  /** The thinking-orbs animations it goes through. */
  states: readonly string[]
  /** The CSS variable of its tint. */
  tint: `--${string}`
  speed: number
}
export const WORK_ORBS = {
  think: { states: ['solving', 'composing', 'shaping', 'weaving'], tint: '--orb-think', speed: 1 },
  tool: { states: ['searching', 'connecting', 'working'], tint: '--orb-tool', speed: 1.3 },
  // (the person is needed: calm, in the colour of the line over the input)
  wait: { states: ['breathing', 'listening'], tint: '--orb-wait', speed: 0.7 },
} as const satisfies Record<WorkOrbPhase, WorkOrbSet>
export type WorkOrbState = (typeof WORK_ORBS)[WorkOrbPhase]['states'][number]

/** How long one animation goes while the step stays the same. */
export const ORB_TURN_MS = 7000
/** The least one is shown: steps quicker than this do not make the orb flicker. */
export const ORB_HOLD_MS = 1500

export const workOrbPhase = (w: Pick<AgentWorking, 'tool' | 'waiting'>): WorkOrbPhase => (w.waiting ? 'wait' : w.tool ? 'tool' : 'think')

/** The next animation of a phase: any of its set but the one shown now (`random` — 0…1). */
export function nextWorkOrb(phase: WorkOrbPhase, now?: WorkOrbState, random = Math.random()): WorkOrbState {
  const others = (WORK_ORBS[phase].states as readonly WorkOrbState[]).filter((s) => s !== now)
  return others[Math.min(others.length - 1, Math.floor(random * others.length))]
}
