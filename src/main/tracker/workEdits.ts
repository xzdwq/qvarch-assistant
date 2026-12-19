import type { LocalTask } from '../../shared/types'
import type { AppContext } from '../app/appContext'

/** «Моя работа»: the tasks of a day and the person's own tasks — saved, the windows told (the window and the AI alike). */

/** A task reference as given (a key, its title), or none. */
export const taskRef = (t: unknown): { key: string; summary: string } | undefined => {
  const x = t as { key?: unknown; summary?: unknown } | null
  return x && typeof x.key === 'string' && x.key.trim() ? { key: x.key.trim(), summary: typeof x.summary === 'string' ? x.summary : '' } : undefined
}

/** The tasks taken for the day (the whole list, in order; each once). */
export function setDayTasks(app: AppContext, day: string, tasks: unknown): void {
  const d = app.store.day(day)
  const list = (Array.isArray(tasks) ? tasks : []).map(taskRef).filter((x): x is { key: string; summary: string } => !!x)
  d.dayTasks = list.filter((t, i) => list.findIndex((x) => x.key === t.key) === i)
  app.store.markDirty(day)
  app.store.flush()
  app.broadcast()
}

/** An own task created (no number yet — it gets the next Q-n) or updated. */
export function saveTask(app: AppContext, t: LocalTask): LocalTask {
  const task = app.store.putTask({ ...t, title: t.title.trim() || 'Без названия' })
  app.emitToAll('onTasks', app.store.tasks())
  app.broadcast() // a renamed task shows its new title on the calendar / blocks
  return task
}
