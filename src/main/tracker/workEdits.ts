import type { LocalTask } from '../../shared/types'
import type { AppContext } from '../app/appContext'

/** «Моя работа»: the person's own tasks — saved, the windows told (the window and the AI alike). */

/** A task reference as given (a key, its title), or none. */
export const taskRef = (t: unknown): { key: string; summary: string } | undefined => {
  const x = t as { key?: unknown; summary?: unknown } | null
  return x && typeof x.key === 'string' && x.key.trim() ? { key: x.key.trim(), summary: typeof x.summary === 'string' ? x.summary : '' } : undefined
}

/** An own task created (no number yet — it gets the next Q-n) or updated. */
export function saveTask(app: AppContext, t: LocalTask): LocalTask {
  const task = app.store.putTask({ ...t, title: t.title.trim() || 'Без названия' })
  app.emitToAll('onTasks', app.store.tasks())
  app.broadcast() // a renamed task shows its new title on the calendar / blocks
  return task
}
