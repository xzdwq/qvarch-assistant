import { randomUUID } from 'node:crypto'
import { remindAt } from '../../shared/repeat'
import { dayEnd, dayKey, mergeEntries, pinLanes, putEntry } from '../../shared/timeline'
import type { Note } from '../../shared/types'
import type { AppContext } from '../app/appContext'
import { addEntryOnFreeLane, moveEntry, OUTLOOK_RO, removeEntry, saveEntry, savedByPerson } from '../tracker/dayEdits'
import { saveTask, setDayTasks, taskRef } from '../tracker/workEdits'
import type { Series } from '../tracker/series'
import { handle, listen } from './router'

/** The time tracker's window calls: the day's blocks, notes, tasks of the day, repeats, the cut marker. */
export function registerTrackerIpc(app: AppContext, series: Series): void {
  const { store } = app
  /** The day changed: saved now, the windows told. */
  const changed = (day: string) => {
    store.markDirty(day)
    store.flush()
    app.broadcast()
  }

  handle('getDay', (_e, day) => store.day(day))
  handle('getLive', () => app.live())
  // a recorded event: edited as any, its mark and its stretched end stay the recording's
  handle('saveEntry', (_e, day, input, opts) => saveEntry(app, day, savedByPerson(app.recording.guard(day, input)), opts))

  // ---------- «Запись»: events whose end follows the clock ----------
  handle('recordStart', (_e, kind, label) => app.recording.begin(kind, label))
  handle('recordSet', (_e, day, id, on) => app.recording.set(day, id, on))
  handle('mergeEntries', (_e, day, ids) => {
    const d = store.day(day)
    if (d.entries.some((e) => ids.includes(e.id) && e.outlook)) throw new Error(OUTLOOK_RO)
    const r = mergeEntries(d.entries, ids)
    if (!r) return undefined
    d.entries = pinLanes(
      putEntry(
        d.entries.filter((e) => !r.removed.includes(e.id)),
        r.merged,
      ),
    )
    changed(day)
    return r.merged
  })
  handle('moveEntry', (_e, from, to, id, start, end) => moveEntry(app, from, to, id, start, end))
  handle('deleteEntry', (_e, day, id) => {
    if (store.day(day).entries.find((e) => e.id === id)?.outlook) throw new Error(OUTLOOK_RO)
    removeEntry(app, day, id)
    store.flush()
    app.broadcast()
  })

  // ---------- repeats & reminders ----------
  handle('repeatEntry', (_e, day, id, rule, count) => series.repeat(day, id, rule, count))
  handle('seriesSave', (_e, day, input) => series.save(day, input))
  handle('seriesDelete', (_e, day, id) => series.remove(day, id))
  handle('setRemind', (_e, day, id, remind) => {
    const e = store.day(day).entries.find((x) => x.id === id)
    if (!e) return
    if (remind) e.remind = { before: remind.before, at: remind.at }
    else delete e.remind
    // (the person's touch: an AI draft is theirs now)
    delete e.aiDraft
    changed(day)
  })

  // ---------- quick notes ----------
  handle('saveNote', (_e, day, input) => {
    const d = store.day(day)
    const prev = d.notes.find((n) => n.id === input.id)
    const note: Note = { ...prev, id: input.id, at: input.at, text: input.text, updatedAt: Date.now() }
    // undefined — the reminder stays as it was; null — removed; a new time — it will fire again
    if (input.remind === null) delete note.remind
    else if (input.remind) note.remind = remindAt(input.remind, note.at) === remindAt(prev?.remind, note.at) && prev?.remind ? prev.remind : { at: input.remind.at, before: input.remind.before }
    d.notes = [...d.notes.filter((n) => n.id !== note.id), note]
    changed(day)
    return note
  })
  handle('deleteNote', (_e, day, id) => {
    const d = store.day(day)
    const audio = d.notes.find((n) => n.id === id)?.audio
    // a transcription still running / queued for this note is stopped first (process killed, temp files removed)
    app.voice.cancel(id)
    if (audio) app.voice.removeAudio(audio.file)
    d.notes = d.notes.filter((n) => n.id !== id)
    changed(day)
  })
  handle('noteToTask', (_e, day, noteId) => {
    const d = store.day(day)
    const n = d.notes.find((x) => x.id === noteId)
    if (!n) throw new Error('Заметка не найдена')
    // the note becomes a "Задача" block on the timeline (now, 30 min); the note goes
    const text = (n.text.trim() || n.transcript?.trim() || '').replace(/\r/g, '')
    const [first, ...rest] = text.split('\n')
    const title = (first ?? '').replace(/^[#>*\-\s]+/, '').slice(0, 160) || 'Задача из заметки'
    const description = [rest.join('\n').trim(), n.transcript && n.text.trim() ? `Расшифровка:\n${n.transcript}` : ''].filter(Boolean).join('\n\n') || undefined
    const start = day === dayKey(Date.now()) ? Math.floor(Date.now() / 60_000) * 60_000 : n.at
    const entry = addEntryOnFreeLane(app, day, { id: randomUUID(), start, end: Math.min(dayEnd(day), start + 30 * 60_000), kind: 'task', label: title, description, source: 'manual', ...(n.remind ? { remind: n.remind } : {}) })
    app.voice.cancel(noteId)
    if (n.audio) app.voice.removeAudio(n.audio.file)
    d.notes = d.notes.filter((x) => x.id !== noteId)
    changed(day)
    return entry
  })

  // ---------- «Моя работа»: the tasks of the day, a block's task ----------
  handle('setDayTasks', (_e, day, tasks) => setDayTasks(app, day, tasks))
  handle('setEntryTask', (_e, day, id, task) => {
    const e = store.day(day).entries.find((x) => x.id === id)
    if (!e) throw new Error('Запись не найдена')
    // an Outlook meeting too: only its task changes (time and title stay Outlook's)
    const t = task === null ? undefined : taskRef(task)
    delete e.aiDraft
    if (t) e.task = t
    else delete e.task
    changed(day)
  })

  // ---------- own tasks ----------
  handle('tasks', () => store.tasks())
  handle('saveTask', (_e, t) => saveTask(app, t))

  // ---------- the cut marker ----------
  handle('getSelection', () => app.selection)
  listen('setSelection', (_e, sel) => {
    app.selection = sel
    app.broadcast()
  })
}
