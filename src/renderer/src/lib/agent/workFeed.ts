import { computed, shallowRef } from 'vue'
import type { ChatMessage } from '@shared/transport/chat'
import type { TrajStep } from '@shared/agent/trajectory'
import { TURN_LOGS_MAX } from '@shared/agent/turnLog'
import { itemsOfSteps, turnMemo, withItem, type AgentWorkNote, type TurnMemo, type WorkItem } from '@shared/agent/workFeed'
import { cleanRoomPrefs, cleanWorkPrefs, DEFAULT_WORK_PREFS, ROOM_WORK_PREFS_KEY, thinkModeFor, withRoomPref, WORK_PREFS_KEY, type RoomWorkPrefs, type ThinkMode, type WorkPrefs, type WorkShown } from '@shared/agent/workPrefs'
import { isRecord, storedRef } from '../storedRef'
import { roomPaths } from './roomPaths'

/**
 * The agents' work in the chats of this window: what is shown of it and whether the models reason (for all chats, a
 * chat's own), the turns going on item by item, and which turn wrote a message (its reasoning is in the turn's record
 * on this computer — never in the message).
 */

// ---------- the settings ----------
const all = storedRef<WorkPrefs>(WORK_PREFS_KEY, DEFAULT_WORK_PREFS)
const own = roomPaths<RoomWorkPrefs>(ROOM_WORK_PREFS_KEY, (v): v is Record<string, RoomWorkPrefs> => isRecord(v) && Object.values(v).every(isRecord))

/** The setting for all chats. */
export const workPrefs = computed(() => cleanWorkPrefs(all.value))
export const setWorkPref = <K extends keyof WorkPrefs>(key: K, value: WorkPrefs[K]): void => void (all.value = { ...workPrefs.value, [key]: value })
/** A chat's own values (one not set — as for all). */
export const roomWorkPrefs = (room: string): RoomWorkPrefs => cleanRoomPrefs(own.of(room))
export const setRoomWorkPref = <K extends keyof WorkPrefs>(room: string, key: K, value: WorkPrefs[K] | undefined): void => own.set(room, withRoomPref(roomWorkPrefs(room), key, value))
/** What a chat shows of the work. */
export const workShownIn = (room: string): WorkShown => roomWorkPrefs(room).show ?? workPrefs.value.show
/** Whether an AI's model is to reason in a chat's turn. */
export const thinkIn = (room: string, profile?: ThinkMode): ThinkMode => thinkModeFor({ room: roomWorkPrefs(room).think, profile, all: workPrefs.value.think })

// ---------- the turns going on ----------
const feeds = shallowRef<ReadonlyMap<string, { room: string; items: WorkItem[] }>>(new Map())
export function tellWork(n: AgentWorkNote): void {
  feeds.value = new Map(feeds.value).set(n.turn, { room: n.room, items: withItem(feeds.value.get(n.turn)?.items ?? [], n.item) })
}
export function endWork(turn: string): void {
  if (!feeds.value.has(turn)) return
  const next = new Map(feeds.value)
  next.delete(turn)
  feeds.value = next
}
/** The work going on in a room, a list a turn. */
export const liveWorkIn = (room: string): Array<{ turn: string; items: WorkItem[] }> => [...feeds.value].filter(([, f]) => f.room === room).map(([turn, f]) => ({ turn, items: f.items }))

// ---------- the turns behind the messages ----------
/** The turn of a message, by the writer's own id of it (the same before and after the server); as many as the records kept. */
const memos = storedRef<Record<string, TurnMemo>>('qa.agent.messageTurns', {})
const keyOf = (m: Pick<ChatMessage, 'id' | 'clientId'>) => m.clientId ?? m.id
/** A message's turn remembered, when its record says more than the message. */
export function rememberTurn(m: Pick<ChatMessage, 'id' | 'clientId'>, turn: string, steps: readonly TrajStep[]): void {
  const memo = turnMemo(turn, steps)
  if (memo) memos.value = Object.fromEntries([...Object.entries(memos.value), [keyOf(m), memo]].slice(-TURN_LOGS_MAX))
}
export const turnOfMessage = (m: Pick<ChatMessage, 'id' | 'clientId'>): TurnMemo | undefined => memos.value[keyOf(m)]
/** A turn's work from its record (gone from this computer — none). */
export async function workOfTurn(turn: string): Promise<WorkItem[] | undefined> {
  const log = await window.qa.agentTurnLog(turn).catch(() => undefined)
  return log && itemsOfSteps(log.steps)
}
