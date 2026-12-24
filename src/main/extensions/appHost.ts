import type { JiraIssue } from '../../shared/jira'
import type { ToolCtx } from '../mcpTools'

/** A task's last change of status: who made it — the signed-in person or not. */
export interface StatusChange {
  id: string
  from: string
  to: string
  at: number
  mine: boolean
}
/** A task as it is now (`stale` — its source did not answer: as the app knew it). */
export type TaskNow = JiraIssue & { statusChange?: StatusChange; stale?: true }

/** What of the app the extensions' actions are made of (the same services the app and the AI's tools use). */
export type AppHost = Pick<ToolCtx, 'ui' | 'findIssues' | 'issue' | 'tasks' | 'day' | 'saveEntry' | 'kinds' | 'tree'> & {
  /** The window asked for something a person answers (a form): waited for as long as they need, a window not there yet too. */
  askPerson: <T>(op: string, args: Record<string, unknown>, signal: AbortSignal) => Promise<T>
  /** The system tells the person when the window is not in front; a click shows it. What is returned takes it away. */
  tellAway: (title: string, body: string) => () => void
  /** The system tells the person, wherever they are. */
  notify: (title: string, body: string) => void
  /** A task read from its source now; none — no such task. */
  taskNow: (keyOrId: string) => Promise<TaskNow | undefined>
  /** Any field of a task by its name or id. */
  taskField: (keyOrId: string, field: string) => Promise<unknown>
  /** A site's picture (with the person's sign-in there) kept in the notebook: its path. */
  image: (url: string) => Promise<string>
  /** The AI's profiles and one plain question to one of them (set once the AI is there). */
  ai?: {
    profiles: () => ReadonlyArray<{ id: string; name: string }>
    ask: (profileId: string, prompt: string, text: string, signal: AbortSignal) => Promise<string>
  }
}

/** Who calls: the extension, and whether its background still waits. */
export interface CallFrom {
  extId: string
  name: string
  signal: AbortSignal
}
/** A method of `ext.app`: its arguments are the extension's word — checked by it. */
export type AppMethod = (h: AppHost, from: CallFrom, ...args: unknown[]) => unknown

/** The one argument with fields, whatever was given. */
export const fieldsOf = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** A text needed (trimmed); none — an error naming it. */
export function textArg(v: unknown, name: string, max = 1000): string {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
  if (!s) throw new Error(`Нужно: ${name}`)
  if (s.length > max) throw new Error(`Слишком длинно: ${name} (до ${max} знаков)`)
  return s
}
