/// <reference types="vite/client" />
import type { ActionBy, ActionDone, ActionRun, Plan } from '@shared/actions/action'
import { checkPlan, runPlan, type PlanDone } from '@shared/actions/plan'
import type { ActionValue } from '@shared/values/value'
import { newNoteWith } from '../../notebook/actionRuns'
import { settingRun } from '../../settings/settingRun'
import { SETTING_FIELDS } from '../../settings/settingFields'
import { appAction, STARTER } from './appActions'

/** How the actions are done, found by the build: each owner's `actionRuns.ts` beside its `actions.ts` (its `runs`, by the same names). */
const FOUND = import.meta.glob<Record<string, ActionRun>>('../../**/actionRuns.ts', { eager: true, import: 'runs' })
const RUNS = new Map<string, ActionRun>([
  ...Object.entries(FOUND).flatMap(([file, runs]) => Object.entries(runs).map(([name, run]) => [`${file.split('/').at(-2)}.${name}`, run] as const)),
  ...SETTING_FIELDS.map((f) => [f.id, settingRun(f)] as const),
])
function run(id: string, values: Record<string, ActionValue>, by: ActionBy): ActionDone | Promise<ActionDone> {
  const own = RUNS.get(id)
  if (own) return own(values, by)
  if (id.startsWith(`${STARTER}.`)) return newNoteWith(id.slice(STARTER.length + 1), values.name)
  throw new Error(`Действие «${id}» описано, но не выполняется`)
}

/** A plan done in the window, whoever made it: checked whole, then step by step. */
export const doPlan = async (plan: Plan, by: ActionBy, signal?: AbortSignal): Promise<PlanDone> => runPlan(checkPlan(plan, appAction, by), (id, values) => run(id, values, by), { signal })
