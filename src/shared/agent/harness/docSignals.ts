import { HARNESS_ENDED, type AiSignal } from './constants'
import type { HarnessRun } from './model'

/** Whether a run goes on: started, not ended, its plan not waiting for «Начать». */
export const isHarnessGoing = (run: Pick<HarnessRun, 'phase'>): boolean => !HARNESS_ENDED.includes(run.phase) && run.phase !== 'confirm'
/** Whether a run waits for the person: its plan to take, a question of its own. */
export const harnessWantsPerson = (run: Pick<HarnessRun, 'phase'>): boolean => run.phase === 'help' || run.phase === 'confirm'

/**
 * What each note shows of the harness in it: its newest run only — an older one (its chat replaced, another chat of the
 * note) left waiting says nothing once a newer one started. Waiting for the person (the plan to take, a question) —
 * `human`; going on — `work`; ended — nothing.
 */
export function harnessDocSignals(runs: Iterable<Pick<HarnessRun, 'doc' | 'phase' | 'startedAt'>>): Map<string, AiSignal> {
  const newest = new Map<string, Pick<HarnessRun, 'phase' | 'startedAt'>>()
  for (const run of runs) {
    if (!run.doc) continue
    const was = newest.get(run.doc)
    if (!was || run.startedAt > was.startedAt) newest.set(run.doc, run)
  }
  const m = new Map<string, AiSignal>()
  for (const [doc, run] of newest) {
    if (harnessWantsPerson(run)) m.set(doc, 'human')
    else if (isHarnessGoing(run)) m.set(doc, 'work')
  }
  return m
}
