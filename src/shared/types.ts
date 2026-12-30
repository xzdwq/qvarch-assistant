import type { Remind, RepeatRule } from './repeat'
import type { OutlookSource } from './outlook'
import type { Contrast, Scheme } from './contrast'
import type { AudioNoteKind } from './tracker/constants'
import type { AttrDef, EntryAttrs } from './tracker/attributes'
import type { LoggedSource } from './tracker/activity'
import type { ChatPrefs, TransportPrefs } from './transport/constants'
import type { IslandPanelView, OrbMode } from './islandChat'
import type { SafePrefs } from './safe/safe'
import type { DictationLanguages, DictationRule } from './voice/dictationRules'
import type { SpeechLanguage } from './voice/speechModels'
/** Epoch milliseconds. */
export type Ms = number

/** A continuous period while the PC was on and awake (boot/resume → sleep/shutdown). */
/** Detected call: the microphone is held by a call app (Teams, Zoom, …). */
export interface CallSegment {
  start: Ms
  end: Ms
  app: string
  /** mic — the microphone is held by a call app; teams — the Teams status says "in a call" (works muted). */
  source: 'mic' | 'teams'
  /** The timeline block created for this call (kept in sync while the call lasts; not re-created if deleted). */
  entryId?: string
  /** The call window's title (who / which meeting) — only with title capture on. */
  title?: string
}

/** Id of a kind of activity (built-in or user-defined in settings). */
export type EntryKind = string

/** A kind of activity: shown as a button in the island and as a colour + icon on the timeline. */
export interface KindDef {
  id: EntryKind
  label: string
  color: string
  /** Icon name from the renderer icon set. */
  icon: string
  /** Counts as work time. Breaks and lunch are not; undefined → productive (except built-in break/lunch). */
  productive?: boolean
  /** Kept in settings (old blocks still show it) but not offered as a button / in menus. */
  hidden?: boolean
}
export type EntrySource = 'manual' | 'ai' | 'detected' | 'outlook'

/**
 * A labelled block on the timeline. Overlapping blocks live on parallel lanes (several timelines);
 * what belongs together is linked explicitly (DayData.links), not nested.
 */
export interface Entry {
  id: string
  start: Ms
  end: Ms
  kind: EntryKind
  label: string
  /** Longer text under the title (the lines after the first one in the description field). */
  description?: string
  /** The Jira task this time was spent on. */
  task?: { key: string; summary: string }
  source: EntrySource
  /** Placed by the AI and not touched by the person since (the AI may still change it; any save from the window takes it off). */
  aiDraft?: true
  /**
   * Main-line lane (0 = the main timeline, 1+ = parallel timelines below). Stored so a block stays on its
   * timeline when moved horizontally; changed only by an explicit vertical move into a free slot.
   * Undefined (older data / auto) → placed on the first free lane.
   */
  lane?: number
  /**
   * A meeting from Outlook: its event id and what was synced (start|end|title) — while the block still
   * matches it, Outlook changes apply; once the user edits it, it is the user's.
   */
  outlook?: { id: string; sig: string; online?: boolean; joinUrl?: string; organizer?: string }
  /** A reminder (a notification at the start / N min before / at a set time). */
  remind?: Remind
  /** One of a repeated series (copies every hour / day / week / year). */
  series?: { id: string; rule: RepeatRule }
  /** When it was made (events made before 0.106 have none). */
  created?: Ms
  /** «Запись»: its end follows the clock (now, or once its time comes) until stopped (shared/tracker/recording). */
  recording?: true
  /** Its attributes' values: attribute id → option id (shared/tracker/attributes). */
  attrs?: EntryAttrs
}

/** A quick note typed in the island (click the orb). Its block is resolved by time — see noteEntry(). */
export interface Note {
  id: string
  /** When the note was started — places it on the timeline. */
  at: Ms
  text: string
  updatedAt: Ms
  /** A voice note / a call recording: the audio file (relative to the data folder). */
  audio?: { file: string; durationSec: number; kind: AudioNoteKind }
  /** Local speech-to-text of the audio. */
  transcript?: string
  /** The own task this note was turned into. */
  taskId?: string
  /** A reminder at a set time. */
  remind?: Remind
  /** Dictated for a block: its transcript fills the block's text (and they stay linked). */
  entryId?: string
}

/** An own task ("Задачи", besides Jira) — e.g. made from a note in two clicks. */
export interface LocalTask {
  id: string
  /** Its number, Q-1, Q-2… — blocks refer to it by this key (like to a Jira key). */
  key?: string
  title: string
  description?: string
  status: 'todo' | 'progress' | 'review' | 'done'
  /** YYYY-MM-DD */
  due?: string
  project?: string
  estimateMin?: number
  created: Ms
  /** The note it was made from. */
  from?: { day: string; noteId: string }
}

/** Local speech-to-text state. */
export interface VoiceState {
  /** The chosen model is downloaded. */
  modelReady: boolean
  model: string
  models: Array<{ id: string; ready: boolean }>
  /** A model being downloaded, 0..1 */
  downloading?: { id: string; progress: number }
  error?: string
  /** note ids being transcribed */
  busy: string[]
}

export interface DayData {
  /** YYYY-MM-DD in local time. */
  day: string
  calls: CallSegment[]
  entries: Entry[]
  notes: Note[]
  /** Best typing combo of the day (presses less than 3 s apart). */
  combo?: { best: number; at: Ms }
  /** Activity per minute: [minute of day, key presses, mouse px, window switches]. */
  pulse?: Array<[number, number, number, number]>
  /** The automatic lunch block was handled today (its id, or "manual" when the user had one) — never twice. */
  autoLunch?: string
  /** Outlook meetings whose block the user deleted — not brought back by the sync. */
  outlookDismissed?: string[]
}

export interface WorkSchedule {
  /** "HH:MM" */
  start: string
  end: string
  lunchStart: string
  lunchEnd: string
  /** 0 = Sunday … 6 = Saturday */
  workDays: number[]
  /** «Запись» stops by itself at the end of the work day (one started after it goes on); none — it does. */
  stopRecordingAtEnd?: boolean
}

export interface IslandPrefs {
  /** Top-left of the collapsed pill (at a side edge: x — that edge, y — the pill's centre). */
  x?: number
  y?: number
  /** Stuck to a screen edge. */
  dock?: 'top' | 'bottom' | 'left' | 'right'
  /** Keep expanded regardless of hover. */
  pinned?: boolean
  /** Opacity of the collapsed pill, 0.2–1 (the expanded island is always opaque). */
  opacity?: number
  /** What the orb opens: the quick note (default) or the chats. */
  orb?: OrbMode
  /** The chat the island shows (none / '' — the feed: the latest with unread messages). */
  chatRoom?: string
  /** What the unfolded island shows: the day (default) or the chats. */
  panelView?: IslandPanelView
}

/** What the interface shows (Настройки → Интерфейс). */
export interface UiPrefs {
  /** Mini island: call name, date, typing combo, activity wave, block chips, totals line. */
  pill: { app: boolean; date: boolean; combo: boolean; wave: boolean; chips: boolean; stats: boolean }
  /** The island stuck to a screen edge (slim): the orb, the day's time, the countdown to the next Outlook meeting, the wave. */
  dock: { orb: boolean; time: boolean; next: boolean; wave: boolean }
  /** Island: date, activity wave, totals under the timeline. */
  island: { date: boolean; wave: boolean; totals: boolean }
  /**
   * The main timeline following the time: on/off; how often it moves (s); where "now" stands (px from the
   * left); after a manual move it comes back in idleSec; the scale — kept as it is or a set span (min).
   */
  timeline: { follow: boolean; stepSec: number; leftPx: number; idleSec: number; zoom: 'keep' | 'fixed'; spanMin: number; countdown: 'any' | 'outlook' }
  /** The look: the scheme (dark, light, as Windows), contrast, the accent colour, the panels' corners (px), numbers in the mono face. */
  theme: { scheme: Scheme; contrast: Contrast; accent: string; radius: number; mono: boolean }
  /**
   * The main menu: the bar's sections in the user's order (hidden ones are not shown); `tools` — what stands in
   * «Инструменты», in its order (the sections moved there and its own tools — shared/places).
   */
  menu: { order: string[]; hidden: string[]; tools: string[] }
  /** The header's search line: the key that opens it from anywhere in the window ('' — none). */
  search: { hotkey: string }
}
export type UiPrefsPatch = { [K in keyof UiPrefs]?: Partial<UiPrefs[K]> }

export interface Settings {
  schedule: WorkSchedule
  kinds: KindDef[]
  /** The events' attributes: the person's lists (shared/tracker/attributes). */
  attributes: AttrDef[]
  /** Record window/tab titles of active apps (privacy: off by default). */
  captureTitles: boolean
  /** Count key presses for the typing combo (only the moments — never which keys). */
  countKeys: boolean
  /** The day's log for the AI (data/activity.db): which sources are written down. */
  activityLog: Record<LoggedSource, boolean>
  /** Jira Cloud (OAuth 2.0 with the user's own Atlassian app). The secret is stored encrypted, not here. */
  jira: { clientId?: string; projects: string[]; site?: string; syncMin: number }
  /**
   * Outlook / Teams over Microsoft Graph (the user's own app registration, public client — no secret).
   * syncMin — how often meetings are fetched; meetings → blocks; calls → linked to meetings; presence → a call signal.
   */
  outlook: { source: OutlookSource; clientId?: string; tenantId?: string; syncMin: number; meetings: boolean; presence: boolean }
  /**
   * Local speech-to-text — on/off, right after recording, which model, the language spoken; micId — the microphone
   * ('' — the system's default); hotkey — starts and ends the dictation ('' — none).
   */
  voice: { enabled: boolean; autoTranscribe: boolean; model: string; micId?: string; language: SpeechLanguage; hotkey: string; rules: DictationRule[]; languages: DictationLanguages }
  /** The transport server (the access code is kept encrypted, not here) and the chat (shared/transport/constants). */
  transport: TransportPrefs
  chat: ChatPrefs
  /** «Сейф»: when an opened document locks by itself. */
  safe: SafePrefs
  idleThresholdSec: number
  sampleIntervalMs: number
  autoStart: boolean
  island: IslandPrefs
  ui: UiPrefs
  /** The app's environment variables, a line each («ИМЯ=значение»): the proxy (HTTP_PROXY…) and any other (main/app/appEnvironment). */
  env: string
}

/** Settings as exposed to renderers. */
export type PublicSettings = Settings

export interface SettingsPatch {
  schedule?: Partial<WorkSchedule>
  kinds?: KindDef[]
  /** The whole list: an attribute left out is deleted — its values go off every event (as do values taken out of a list). */
  attributes?: AttrDef[]
  captureTitles?: boolean
  countKeys?: boolean
  activityLog?: Partial<Record<LoggedSource, boolean>>
  jira?: { clientId?: string; projects?: string[]; site?: string; syncMin?: number }
  outlook?: Partial<Settings['outlook']>
  voice?: Partial<Settings['voice']>
  transport?: Partial<TransportPrefs>
  chat?: Partial<ChatPrefs>
  safe?: Partial<SafePrefs>
  idleThresholdSec?: number
  sampleIntervalMs?: number
  autoStart?: boolean
  island?: Partial<IslandPrefs>
  ui?: UiPrefsPatch
  env?: string
}

export interface LiveStatus {
  now: Ms
  inCall: boolean
  callApp?: string
}

/**
 * The cut marker: a range the user picked on a timeline but has not labelled yet.
 * Shared between the island and the main window, kept until it is used or cleared.
 */
export interface Selection {
  day: string
  start: Ms
  /** undefined → follows "now" */
  end?: Ms
}

export interface DayStateMessage {
  day: DayData
  /** The day's revision: the same — the day did not change since a message with it (a window may skip it). */
  dayRev: number
  /** The revision of all the days: the same — no day changed (totals over the days need no reload). */
  daysRev: number
  live: LiveStatus
  selection: Selection | null
}
