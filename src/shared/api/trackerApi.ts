import type { DayData, DayStateMessage, Entry, LiveStatus, LocalTask, Note, VoiceState } from '../types'
import type { RangeDay } from '../report'
import type { ComboState } from '../combo'
import type { PulsePoint } from '../pulse'
import type { Remind, RepeatRule } from '../repeat'
import type { AudioNoteKind } from '../tracker/constants'
import type { DayEventsMessage, EventRef } from '../noteEvents'
import type { DictationMessage, DictationState } from '../voice/dictation'

/** Tracker: days, blocks, notes, voice, own tasks, repeats, live activity. */
export interface QaTrackerApi {
  getDay(day: string): Promise<DayData>
  getLive(): Promise<LiveStatus>
  /**
   * Create or update an entry (by id). By default overlapping main-line entries are trimmed;
   * with `overlap` (moving a block) they are left alone and the overlap is shown in parallel.
   */
  saveEntry(day: string, entry: Omit<Entry, 'id'> & { id?: string }, opts?: { overlap?: boolean }): Promise<Entry>
  /** «Запись» begun now: a new event of this kind whose end follows the clock until stopped (any number at once). */
  recordStart(kind: string, label: string): Promise<Entry>
  /** A recording started on an event (going on or ahead) / stopped (it ends at the moment). */
  recordSet(day: string, id: string, on: boolean): Promise<void>
  /** Merge entries into the earliest one (spanning all); entries in between go parallel. */
  mergeEntries(day: string, ids: string[]): Promise<Entry | undefined>
  /** Reports / the week sheet: the blocks of every day with data in [from, to] and how long QA was on. */
  rangeDays(from: string, to: string): Promise<RangeDay[]>
  /** Every event of every day, light — the notebook's «@» list and its chips. */
  eventsIndex(): Promise<EventRef[]>
  deleteEntry(day: string, id: string): Promise<void>
  /** Moves a block to [start, end] — on the same day or another one (its links follow). */
  moveEntry(from: string, to: string, id: string, start: number, end: number): Promise<void>
  /** Create or update a quick note (autosaved while typing). */
  saveNote(day: string, note: { id: string; at: number; text: string; remind?: Remind | null }): Promise<Note>
  deleteNote(day: string, id: string): Promise<void>
  // ---------- voice ----------
  voiceState(): Promise<VoiceState>
  onVoice(cb: (s: VoiceState) => void): () => void
  /** Downloads a speech model (checked by SHA-256). */
  voiceDownloadModel(id: string): Promise<void>
  /** Deletes a downloaded model (frees the space). */
  voiceDeleteModel(id: string): Promise<void>
  /** A recording becomes a note (voice note or a call recording). */
  saveAudioNote(day: string, note: { id: string; at: number; durationSec: number; kind: AudioNoteKind; text?: string; entryId?: string }, audio: Uint8Array): Promise<Note>
  /** 16 kHz mono WAV of the note's audio → transcript (stored on the note). */
  transcribeNote(day: string, noteId: string, wav: Uint8Array): Promise<string>
  readAudio(file: string): Promise<Uint8Array>
  // ---------- dictation into the field with the caret ----------
  dictationState(): Promise<DictationState>
  onDictation(cb: (s: DictationState) => void): () => void
  /** The microphone's sound, «Стоп», «Отмена»… */
  dictationTell(m: DictationMessage): void
  /** Own tasks (besides Jira). */
  tasks(): Promise<LocalTask[]>
  saveTask(t: LocalTask): Promise<LocalTask>
  onTasks(cb: (tasks: LocalTask[]) => void): () => void
  /** A note becomes an own task (the note stays, linked to it). */
  noteToTask(day: string, noteId: string): Promise<Entry>
  /** «Моя работа»: the tasks taken for the day (the whole list, in order). */
  /** A block (an Outlook meeting / a call too) given to a task — or taken from it (null). */
  setEntryTask(day: string, id: string, task: { key: string; summary: string } | null): Promise<void>
  onDayState(cb: (msg: DayStateMessage) => void): () => void
  /** A day's events changed (made, renamed, moved, deleted): its new events — the notebook's chips follow. */
  onDayEvents(cb: (msg: DayEventsMessage) => void): () => void
  /** Blocks, links and notes of the stored days in [from, to] (the task calendar). */
  calendarRange(from: string, to: string): Promise<Array<Pick<DayData, 'day' | 'entries' | 'notes'>>>
  /** Live typing combo (sent on every batch of key presses). */
  onCombo(cb: (c: ComboState) => void): () => void
  getCombo(): Promise<ComboState>
  /** Live activity bins (1 s) — keys, mouse travel, window switches. */
  onPulse(cb: (bins: PulsePoint[]) => void): () => void
  /** The recent live bins (last few minutes). */
  getPulse(): Promise<PulsePoint[]>
  // ---------- repeats ----------
  /** Copies of a block every hour / day / week / year (count in all, the block included) — a series. */
  repeatEntry(day: string, id: string, rule: RepeatRule, count: number): Promise<number>
  /** The edit of one block of a series applied to all of them (time shift, length, text, kind, task, reminder). */
  seriesSave(day: string, entry: Entry): Promise<void>
  /** The whole series deleted. */
  seriesDelete(day: string, id: string): Promise<void>
  /** A reminder of a block (also of an Outlook meeting, which is otherwise read-only). */
  setRemind(day: string, id: string, remind: Remind | null): Promise<void>
}
