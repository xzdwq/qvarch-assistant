import type { TraceLine } from './agentLoop'
import { saidWords, type TrajStep } from './trajectory'
import type { WorkShown } from './workPrefs'

/**
 * An agent's work as its chat shows it, whatever it runs on: its reasoning, its words between the tools, each tool —
 * the app's and the AI's own. While it works the items come one by one (a tool — as it begins and as it ends, by one
 * id); after — the same from the turn's record. The reasoning stays on the owner's computer: the message carries the
 * tools only.
 */
export const WORK_KINDS = ['thought', 'words', 'tool'] as const
export type WorkKind = (typeof WORK_KINDS)[number]
export const WORK_STATES = ['run', 'ok', 'fail'] as const
export type WorkState = (typeof WORK_STATES)[number]

export interface WorkItem {
  /** Its place in the turn: the same item told again (a tool ended) replaces itself. */
  id: number
  kind: WorkKind
  state: WorkState
  /** The reasoning, the words; a tool's arguments. */
  text: string
  tool?: string
  /** What a tool gave back. */
  result?: string
  ms?: number
}
/** An item told to the window. */
export interface AgentWorkNote {
  turn: string
  room: string
  item: WorkItem
}

/** A text of an item at most, characters (the whole one — in the turn's record). */
const THOUGHT_MAX = 20_000
const TOOL_TEXT_MAX = 2_000
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s)
/** An item as it is told and shown: its texts bounded. */
export const workItem = (i: WorkItem): WorkItem => ({
  ...i,
  text: cut(i.text, i.kind === 'tool' ? TOOL_TEXT_MAX : THOUGHT_MAX),
  ...(i.result === undefined ? {} : { result: cut(i.result, TOOL_TEXT_MAX) }),
})

/** The items with one told: put in its place, or after the others. */
export function withItem(items: readonly WorkItem[], item: WorkItem): WorkItem[] {
  const at = items.findIndex((x) => x.id === item.id)
  return at < 0 ? [...items, item] : items.map((x, i) => (i === at ? item : x))
}

/** The tools a message carries (what everyone in the chat sees). */
export const itemsOfTrace = (trace: readonly TraceLine[]): WorkItem[] =>
  trace.map((l, id) => ({ id, kind: 'tool', state: l.ok ? 'ok' : 'fail', text: l.args, tool: l.tool, result: l.result }))

/** A turn's steps as items (its instructions, question and answer are not work; its last words are the answer). */
export function itemsOfSteps(steps: readonly TrajStep[]): WorkItem[] {
  const lastTool = steps.findLastIndex((s) => s.kind === 'tool')
  const items = steps.flatMap((s, i): Array<Omit<WorkItem, 'id'>> => {
    if (s.kind === 'tool') return [{ kind: 'tool', state: s.failed ? 'fail' : 'ok', text: s.text, tool: s.tool, result: s.result ?? '', ms: s.ms }]
    if (s.kind !== 'model') return []
    const words = i < lastTool ? saidWords(s) : ''
    return [...(s.thought ? [{ kind: 'thought' as const, state: 'ok' as const, text: s.thought, ms: s.ms }] : []), ...(words ? [{ kind: 'words' as const, state: 'ok' as const, text: words }] : [])]
  })
  return items.map((x, id) => workItem({ id, ...x }))
}

/** The kinds seen at each setting. */
const SEEN: Record<WorkShown, readonly WorkKind[]> = { none: [], tools: ['tool'], all: WORK_KINDS }
export const itemsShown = (items: readonly WorkItem[], show: WorkShown): WorkItem[] => items.filter((i) => SEEN[show].includes(i.kind))

/** What is remembered of a turn beside its message: its record, how long it reasoned (none — it did not). */
export interface TurnMemo {
  turn: string
  thoughtMs?: number
}
/** The memo of a turn whose record says more than its message (none — it does not). */
export function turnMemo(turn: string, steps: readonly TrajStep[]): TurnMemo | undefined {
  const items = itemsOfSteps(steps).filter((i) => i.kind !== 'tool')
  if (!items.length) return undefined
  const thoughts = items.filter((i) => i.kind === 'thought')
  return { turn, ...(thoughts.length ? { thoughtMs: thoughts.reduce((n, i) => n + (i.ms ?? 0), 0) } : {}) }
}
/** «Рассуждал 12 с». */
export const thoughtFor = (ms: number): string => {
  const sec = Math.round(ms / 1000)
  return `Рассуждал ${sec < 1 ? 'меньше секунды' : sec < 60 ? `${sec} с` : `${Math.floor(sec / 60)} мин ${sec % 60} с`}`
}
