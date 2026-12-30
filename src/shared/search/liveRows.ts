import { paramFor, type Plan } from '../actions/action'
import { showValue } from '../values/values'
import { filledRow, planLabel, planRow, type ActionBench, type PlanAsk } from './planRows'
import type { SearchLabel, SearchPick, SearchRow } from './rows'

/** What a live source finds: its values, each done with the source's own action — or given to a chain that needs such. */

export interface LiveValue {
  /** The value itself (an address, a tab's id, an emoji). */
  key: string
  title: string
  hint?: string
}
export interface LiveHit extends LiveValue {
  /** The row's own id, when one value may be found twice (a page kept in two folders); none — the value is. */
  id?: string
  place?: string
  /** In a tree: how deep; a folder (its key — its own id). */
  depth?: number
  folder?: true
  /** Several values in one row (the emoji). */
  values?: readonly LiveValue[]
}
/** What the rows need of a source. */
export interface LiveKind {
  id: string
  icon: string
  /** The type of its values. */
  gives: string
  /** The action done with one that is picked. */
  does: string
  /** What Enter does, in a word. */
  verb: string
  /** Such a value may hold the search: what has it. */
  holds?: true
}
/** The chain that needs a value, if the line is putting one together. */
export interface LiveInto {
  plan: Plan
  ask: PlanAsk
}

export function liveRow(k: LiveKind, h: LiveHit, bench: ActionBench, into?: LiveInto): SearchRow {
  const base = { key: `${k.id}:${h.id ?? h.key}`, title: h.title, hint: h.hint ?? '', place: h.place ?? '', ...(h.depth === undefined ? {} : { depth: h.depth }) }
  if (h.folder) return { ...base, icon: 'folder', pick: { do: 'fold' }, folder: true }
  const [first, ...rest] = h.values ?? []
  if (!first) return { ...base, icon: k.icon, verb: k.verb, ...doneWith(k, h, bench, into) }
  const choices = [first, ...rest].map((v) => ({ key: v.key, title: v.title, hint: v.hint, ...doneWith(k, v, bench, into) }))
  return { ...base, icon: k.icon, verb: k.verb, pick: choices[0].pick, label: choices[0].label, choices, start: 0 }
}
function doneWith(k: LiveKind, v: LiveValue, bench: ActionBench, into?: LiveInto): { pick: SearchPick; label?: SearchLabel } {
  if (into) return filledRow(into.plan, into.ask, v.key, bench)
  const does = bench.get(k.does)
  const name = does && paramFor(does, k.gives)
  if (!name) throw new Error(`«${k.id}»: действие «${k.does}» не берёт «${k.gives}»`)
  const plan: Plan = [{ do: k.does, with: { [name]: v.key } }]
  const label = k.holds ? { id: `${k.gives}:${v.key}`, title: showValue(k.gives, v.key), icon: k.icon } : does.gives ? planLabel(plan, bench.get) : undefined
  return { pick: planRow(plan, bench).pick, ...(label ? { label } : {}) }
}
