import { randomUUID } from 'node:crypto'
import { remindAfterEdit } from '../../shared/repeat'
import { firstFreeLane, pinLanes, placeEntry, putEntry } from '../../shared/timeline'
import type { Entry } from '../../shared/types'
import type { AppContext } from '../app/appContext'

/** The day's blocks changed: saved, moved (to another day too), deleted — the store saved, the windows told. */

/** An Outlook meeting is read-only here. */
export const OUTLOOK_RO = 'Встреча из Outlook — её меняет только Outlook'

/**
 * A block created or updated (by id). By default overlapping main-line blocks are trimmed; with `overlap` (moving a
 * block) they are left alone and the overlap is shown in parallel.
 */
export function saveEntry(app: AppContext, day: string, input: Omit<Entry, 'id'> & { id?: string }, opts?: { overlap?: boolean }): Entry {
  const { store } = app
  if (!(input.end > input.start)) throw new Error('Конец записи должен быть позже начала')
  const d = store.day(day)
  const prev = input.id ? d.entries.find((e) => e.id === input.id) : undefined
  if (prev?.outlook) throw new Error(OUTLOOK_RO)
  const entry: Entry = { ...prev, ...input, id: input.id ?? randomUUID(), label: input.label.trim(), created: prev?.created ?? input.created ?? (prev ? undefined : Date.now()) }
  if (entry.created === undefined) delete entry.created
  if (!entry.aiDraft) delete entry.aiDraft
  if (!entry.remind) delete entry.remind
  else entry.remind = remindAfterEdit(entry.remind, entry.start, prev?.remind, Date.now())
  // a new block dropped over existing ones goes to the first free lane; existing blocks keep theirs
  if (opts?.overlap && !prev && entry.lane === undefined) entry.lane = firstFreeLane(d.entries, entry.start, entry.end, entry.id)
  // with overlaps the resulting layout is frozen into every block's lane — it stays exactly as shown
  d.entries = opts?.overlap ? pinLanes(putEntry(d.entries, entry), entry.id) : placeEntry(d.entries, entry, randomUUID)
  store.markDirty(day)
  store.flush()
  app.broadcast()
  return entry
}
/** A block as the person saves it from the window: an AI draft is theirs now (the AI no longer changes it). */
export const savedByPerson = <T extends { aiDraft?: true }>(input: T): T => ({ ...input, aiDraft: undefined })

/** A block at its new time: its reminder goes with it (see remindAfterEdit). */
const movedTo = (e: Entry, start: number, end: number): Entry => ({ ...e, start, end, ...(e.remind ? { remind: remindAfterEdit(e.remind, start, undefined, Date.now()) } : {}) })

/** A block moved to [start, end] — on the same day, or from `from` to `to` (the task calendar). */
export function moveEntry(app: AppContext, from: string, to: string, id: string, start: number, end: number): void {
  placeEntryAt(app, from, to, id, start, end)
  app.store.flush()
  app.broadcast()
}
/** The same for one of many: the caller saves and tells the windows (a flush in between would let go of the days held). */
export function placeEntryAt({ store }: AppContext, from: string, to: string, id: string, start: number, end: number): void {
  if (!(end > start)) throw new Error('Конец должен быть позже начала')
  const a = store.day(from)
  const e = a.entries.find((x) => x.id === id)
  if (!e) throw new Error('Блок не найден')
  if (e.outlook) throw new Error(OUTLOOK_RO)
  // (moved by the person: an AI draft is theirs now)
  delete e.aiDraft
  if (from === to) {
    a.entries = pinLanes(putEntry(a.entries, movedTo(e, start, end)), id)
    store.markDirty(from)
  } else {
    const b = store.day(to)
    a.entries = a.entries.filter((x) => x.id !== id)
    b.entries = pinLanes(putEntry(b.entries, { ...movedTo(e, start, end), lane: firstFreeLane(b.entries, start, end, id) }), id)
    store.markDirty(from)
    store.markDirty(to)
  }
}
/** A block deleted (the caller saves and tells the windows). */
export function removeEntry(app: AppContext, day: string, id: string): void {
  const d = app.store.day(day)
  d.entries = d.entries.filter((e) => e.id !== id)
  app.store.markDirty(day)
}
/** A block deleted by id (an Outlook meeting is refused) — saved, the windows told. */
export function deleteEntry(app: AppContext, day: string, id: string): void {
  if (app.store.day(day).entries.find((e) => e.id === id)?.outlook) throw new Error(OUTLOOK_RO)
  removeEntry(app, day, id)
  app.store.flush()
  app.broadcast()
}
/** Blocks put at their new time together (a shift: each keeps its lane, given in `lane`) — saved, the windows told. */
export function putEntries(app: AppContext, day: string, list: Entry[]): void {
  const d = app.store.day(day)
  if (list.some((e) => d.entries.find((x) => x.id === e.id)?.outlook)) throw new Error(OUTLOOK_RO)
  d.entries = pinLanes(list.map((e) => movedTo(e, e.start, e.end)).reduce(putEntry, d.entries))
  app.store.markDirty(day)
  app.store.flush()
  app.broadcast()
}
/** A new block on the first free lane of its day (made from a note, a recording…). */
export function addEntryOnFreeLane(app: AppContext, day: string, entry: Entry): Entry {
  const d = app.store.day(day)
  entry.lane = firstFreeLane(d.entries, entry.start, entry.end, entry.id)
  d.entries = pinLanes(putEntry(d.entries, entry), entry.id)
  return entry
}
