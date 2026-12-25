import { isRecord } from '../guards'

/**
 * How an AI's work is shown in the chats and whether its model reasons: set for all chats, a chat may have its own.
 * What is shown costs nothing (it is what the model has sent already); reasoning asked for may cost more.
 */

/** Whether the model is asked to reason: left as the model does by itself (nothing sent), on, off. */
export const THINK_MODES = ['model', 'on', 'off'] as const
export type ThinkMode = (typeof THINK_MODES)[number]
export const THINK_TITLES: Record<ThinkMode, string> = { model: 'Как у модели', on: 'Включены', off: 'Выключены' }

/** What of the work is shown: nothing, the tools, the tools with the reasoning. */
export const WORK_SHOWN = ['none', 'tools', 'all'] as const
export type WorkShown = (typeof WORK_SHOWN)[number]
export const WORK_SHOWN_TITLES: Record<WorkShown, string> = { none: 'Ничего', tools: 'Инструменты', all: 'Инструменты и рассуждения' }

export interface WorkPrefs {
  show: WorkShown
  think: ThinkMode
}
/** A chat's own values (one not set — as in all chats). */
export type RoomWorkPrefs = Partial<WorkPrefs>
export const DEFAULT_WORK_PREFS: WorkPrefs = { show: 'all', think: 'model' }

/** Kept in the main window (this computer only): for all chats, and by chat. */
export const WORK_PREFS_KEY = 'qa.agent.work'
export const ROOM_WORK_PREFS_KEY = 'qa.agent.roomWork'

export const isThinkMode = (v: unknown): v is ThinkMode => (THINK_MODES as readonly unknown[]).includes(v)
export const isWorkShown = (v: unknown): v is WorkShown => (WORK_SHOWN as readonly unknown[]).includes(v)

/** A chat's own values as kept: the unknown ones left out. */
export const cleanRoomPrefs = (x: unknown): RoomWorkPrefs => (isRecord(x) ? { ...(isWorkShown(x.show) ? { show: x.show } : {}), ...(isThinkMode(x.think) ? { think: x.think } : {}) } : {})
export const cleanWorkPrefs = (x: unknown): WorkPrefs => ({ ...DEFAULT_WORK_PREFS, ...cleanRoomPrefs(x) })

/** A chat's own values after one was set (`undefined` — back to all chats' one); none left — nothing kept. */
export function withRoomPref<K extends keyof WorkPrefs>(own: RoomWorkPrefs | undefined, key: K, value: WorkPrefs[K] | undefined): RoomWorkPrefs | undefined {
  const next: RoomWorkPrefs = { ...own }
  if (value === undefined) delete next[key]
  else next[key] = value
  return Object.keys(next).length ? next : undefined
}

/** The mode a turn runs with: the chat's own, else the AI's own, else the one for all. */
export const thinkModeFor = (o: { room?: ThinkMode; profile?: ThinkMode; all: ThinkMode }): ThinkMode => o.room ?? o.profile ?? o.all
