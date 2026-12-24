import { workBlock } from '../../../shared/extensions/workBlock'
import { dayKey, MINUTE } from '../../../shared/timeline'
import { parseDayKey } from '../../../shared/tracker/aiBlocks'
import { hhmm } from '../../../shared/tracker/freeSlots'
import { fieldsOf, type AppHost, type AppMethod } from '../appHost'

const titleOf = (h: AppHost) => (key: string) => h.issue(key)?.summary ?? h.tasks().find((t) => t.key?.toUpperCase() === key)?.title

/** «Моя работа»: a block of time added (beside what stands there — nothing is moved), a day's blocks read. */
export const actions = {
  add: (h, _from, raw) => {
    const kinds = h.kinds()
    const { day, entry } = workBlock(raw, Date.now(), (id) => kinds.some((k) => k.id === id), titleOf(h))
    const e = h.saveEntry(day, entry, { overlap: true })
    return { id: e.id, day, start: hhmm(e.start), end: hhmm(e.end) }
  },
  list: (h, _from, raw) => {
    const { day, task } = fieldsOf(raw)
    const key = typeof task === 'string' ? task.trim().toUpperCase() : ''
    return h
      .day(typeof day === 'string' && day ? parseDayKey(day) : dayKey(Date.now()))
      .entries.filter((e) => !key || e.task?.key.toUpperCase() === key)
      .sort((a, b) => a.start - b.start)
      .map((e) => ({ id: e.id, start: hhmm(e.start), end: hhmm(e.end), minutes: Math.round((e.end - e.start) / MINUTE), label: e.label, kind: e.kind, task: e.task ? { key: e.task.key, summary: e.task.summary } : null }))
  },
} satisfies Record<string, AppMethod>
