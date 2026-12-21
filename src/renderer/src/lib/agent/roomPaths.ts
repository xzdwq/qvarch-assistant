import type { Ref } from 'vue'
import { isRecord, readStored, storedRef } from '../storedRef'

const isPathMap = (v: unknown): v is Record<string, string> => isRecord(v) && Object.values(v).every((x) => typeof x === 'string')

/** A value for each chat, kept on this computer under a key (a chat's folder of the computer, a chat's notebook folders). */
export function roomPaths<T = string>(
  key: string,
  valid: (v: unknown) => v is Record<string, T> = isPathMap as (v: unknown) => v is Record<string, T>,
): { map: Ref<Record<string, T>>; of: (room: string) => T | undefined; set: (room: string, value: T | undefined) => void } {
  const map = storedRef<Record<string, T>>(key, readStored(key, {}, valid), false, valid)
  return {
    map,
    of: (room) => map.value[room],
    set: (room, value) => {
      const next = { ...map.value }
      if (value !== undefined) next[room] = value
      else delete next[room]
      map.value = next
    },
  }
}
