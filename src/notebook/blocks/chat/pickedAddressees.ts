import { ref } from 'vue'
import { isRecord, readStored, writeStored } from '@renderer/lib/storedRef'

/**
 * The AI each chat's messages go to (picked at its input): this person's own choice, kept on this computer by the
 * room — after a restart too, and seen by the island's window (same storage).
 */
const KEY = 'qa.chat.addressee'

const isPicks = (v: unknown): v is Record<string, string> => isRecord(v) && Object.values(v).every((id) => typeof id === 'string')
const picks = ref<Record<string, string>>(readStored(KEY, {}, isPicks))
// (the other window picked)
window.addEventListener('storage', (e) => e.key === KEY && (picks.value = readStored(KEY, {}, isPicks)))

/** The agent picked in a room (its id; none — undefined). */
export const pickedIn = (room: string): string | undefined => picks.value[room]

/** The agent a room's messages go to from now on (undefined — none). */
export function pick(room: string, agent: string | undefined): void {
  const next = { ...picks.value }
  if (agent) next[room] = agent
  else delete next[room]
  picks.value = next
  writeStored(KEY, next)
}
