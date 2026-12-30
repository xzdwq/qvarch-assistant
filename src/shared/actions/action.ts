import type { ToolRisk } from '../agent/toolPolicy'
import type { ActionValue } from '../values/value'

/**
 * What can be done in the app from the search line, by the AI (`app_do`) — and by voice one day. An action is said by its
 * owner beside its module: `actions.ts` (its `actions` — plain TypeScript, read by the window, main and the tests), and
 * done in the window by `actionRuns.ts` (its `runs`).
 */

/** A variant of a `choice`. */
export interface ActionOption {
  id: string
  title: string
  words?: readonly string[]
  /** A colour's CSS variable (its value — the colour it has now). */
  cssVar?: `--${string}`
}
/** What an action is given: its type — a module of shared/values. */
export interface ActionParam {
  title: string
  type: string
  optional?: true
  /** A `choice`'s variants. */
  options?: readonly ActionOption[]
  /** A `number`'s limits and what it is counted in. */
  min?: number
  max?: number
  unit?: string
}
export interface ActionSaid {
  title: string
  /** What it is looked for by, Russian and English (whole phrases too: «создать заметку»). */
  words: readonly string[]
  /** What it does, in a line. */
  about: string
  icon: string
  /** It with its values, as a plan's step says it: «Открыть {url}» (none — the title and the values). */
  line?: string
  /** What Enter does in the search line, in a word (none — «выполнить»). */
  verb?: string
  takes?: Readonly<Record<string, ActionParam>>
  /** The type of what it gives to the next step. */
  gives?: string
  risk: ToolRisk
  /** Whether the AI may do it; not — why. */
  ai: true | { none: string }
  /** It only opens what the next step needs: a chain may put it in by itself. */
  bridge?: true
  /** Applied at once, another variant may be tried: the line stays open. */
  stays?: true
  /** The functions it goes with besides its owner. */
  relates?: readonly string[]
}
/** An owner's actions, each by its name. */
export interface ActionSet {
  /** Its place among actions named equally well («создать»). */
  order: number
  /** The owner: a function's id (`panel:check`). */
  of: string
  actions: Readonly<Record<string, ActionSaid>>
}
/** An action as the app has it: `<its owner's folder>.<its name>`. */
export interface AppAction extends ActionSaid {
  id: string
  home: string
  /** One of the many made of a list of ready things (a note begun with a component): not offered for a word all share. */
  ready?: true
}

/** What a step is done with: a value, or what an earlier step (by its place) gave. */
export type StepValue = ActionValue | { from: number }
export interface PlanStep {
  do: string
  with: Readonly<Record<string, StepValue>>
}
export type Plan = readonly PlanStep[]
export const isFrom = (v: StepValue): v is { from: number } => typeof v === 'object'

/** What an action did: a short phrase, and its value for the next step. */
export interface ActionDone {
  said: string
  value?: ActionValue
}
/** Who asked for it. */
export type ActionBy = 'person' | 'ai'
export type ActionRun = (values: Readonly<Record<string, ActionValue>>, by: ActionBy) => ActionDone | Promise<ActionDone>

/** The parameter a value of a type goes to (one it cannot do without first); none — it does not take such. */
export function paramFor(a: ActionSaid, type: string): string | undefined {
  const of = Object.entries(a.takes ?? {}).filter(([, p]) => p.type === type)
  return (of.find(([, p]) => !p.optional) ?? of[0])?.[0]
}
/** The first parameter it cannot do without and has not got. */
export const missingParam = (a: ActionSaid, given: Readonly<Record<string, unknown>>): string | undefined => Object.entries(a.takes ?? {}).find(([name, p]) => !p.optional && given[name] === undefined)?.[0]
/** The words typed after its name go here: the first text not given yet. */
export const textParam = (a: ActionSaid, given: Readonly<Record<string, unknown>> = {}): string | undefined => Object.entries(a.takes ?? {}).find(([name, p]) => p.type === 'text' && given[name] === undefined)?.[0]
