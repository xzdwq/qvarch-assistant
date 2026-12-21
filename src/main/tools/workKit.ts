import { dayKey } from '../../shared/timeline'
import { isAiDraft, parseDayKey } from '../../shared/tracker/aiBlocks'
import { hhmm } from '../../shared/tracker/freeSlots'
import { lanesOf, laneWord } from '../../shared/tracker/shiftBlocks'
import type { Entry } from '../../shared/types'
import type { ToolCtx } from '../mcpTools'
import { opt, str } from './toolArgs'

export const dayArg = { day: { type: 'string', description: 'YYYY-MM-DD; не задан — сегодня' } }
export const laneArg = { lane: { type: 'number', description: 'ряд таймлайна: 0 — основной, 1, 2… — параллельные' } }

/** Who a block is: the person's tool output marks it so the AI knows what it changes. */
const whose = (e: Entry): string => (e.outlook ? ' (Outlook)' : isAiDraft(e) ? ' (черновик ИИ)' : '')

/** What the work tools share: a day and a task named by the model, a kind checked, a block said with its lane. */
export function workKit(c: ToolCtx) {
  return {
    /** A task key as a block refers to it: the Jira task's or the own task's title. */
    taskOf(key: string): { key: string; summary: string } {
      const k = key.trim().toUpperCase()
      const own = c.tasks().find((t) => t.key?.toUpperCase() === k)
      const summary = own?.title ?? c.issue(k)?.summary
      if (summary === undefined) throw new Error(`Нет задачи ${k} — свои: task_list, Jira: jira_issue`)
      return { key: own?.key ?? k, summary }
    },
    kindOf(v: unknown): string {
      const id = str(v, 'kind', 100)
      const kinds = c.kinds()
      if (!kinds.some((k) => k.id === id)) throw new Error(`Нет вида «${id}» — есть: ${kinds.map((k) => `${k.id} (${k.label})`).join(', ')}`)
      return id
    },
    // (a day the model names is validated: a day keyed «tomorrow» must not be written)
    dayOf: (v: unknown): string => {
      const day = opt(v)
      return day ? parseDayKey(day) : dayKey(Date.now())
    },
    /** The day's blocks said one by one (id, time, title, task, lane, whose) — the lanes as the timeline shows them now. */
    saidIn(day: string): (e: Entry) => string {
      const lanes = lanesOf(c.day(day).entries)
      return (e) => `${e.id}: ${hhmm(e.start)}–${hhmm(e.end)} «${e.label}»${e.task ? ` [${e.task.key}]` : ''}${laneWord(lanes.get(e.id))}${whose(e)}`
    },
  }
}

/** A lane the model gave (none — undefined). */
export function laneOf(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 20) throw new Error(`Ряд — целое 0…20, а не «${String(v)}»`)
  return n
}
