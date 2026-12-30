import type { ActionRun } from '@shared/actions/action'
import { shiftDay } from '@shared/timeline'
import { useRecording } from '../../tracker/entry/useRecording'
import { kindLabel } from '../../lib/palette'
import { taskSummary } from '../../lib/taskSummary'
import { todayKey } from '../../lib/today'

/** What is recorded when nothing is said of its kind. */
const WORK_KIND = 'task'
const recording = useRecording()

export const runs: Record<string, ActionRun> = {
  async newTask({ title, due, description }) {
    const t = await window.qa.saveTask({ id: crypto.randomUUID(), title: String(title), status: 'todo', created: Date.now(), ...(due ? { due: String(due) } : {}), ...(description ? { description: String(description) } : {}) })
    return { said: `Создана ${t.key ?? 'задача'}: «${t.title}»`, ...(t.key ? { value: t.key } : {}) }
  },
  async record({ label }) {
    const e = await recording.start(WORK_KIND, label ? String(label) : kindLabel(WORK_KIND))
    return { said: `Идёт запись: «${e.label}»` }
  },
  async recordTask({ task }) {
    const key = String(task)
    const summary = await taskSummary(key)
    const day = todayKey.value
    const e = await recording.start(WORK_KIND, summary || key)
    await window.qa.setEntryTask(day, e.id, { key, summary: summary || key })
    return { said: `Идёт запись по ${key}` }
  },
  async stopRecord() {
    // (one going on through midnight stands in yesterday)
    const days = [shiftDay(todayKey.value, -1), todayKey.value]
    const going = (await Promise.all(days.map(async (day) => (await window.qa.getDay(day)).entries.filter((e) => e.recording).map((e) => ({ day, id: e.id, label: e.label }))))).flat()
    if (!going.length) throw new Error('записей сейчас нет')
    for (const e of going) await recording.set(e.day, e.id, false)
    return { said: `Остановлено: ${going.map((e) => `«${e.label}»`).join(', ')}` }
  },
}
