import type { Ref } from 'vue'
import { isRecord, readStored, storedRef } from '../storedRef'

const isPathMap = (v: unknown): v is Record<string, string> => isRecord(v) && Object.values(v).every((x) => typeof x === 'string')

/** A path for each chat, kept on this computer under a key (a chat's folder, a chat's document). */
export function roomPaths(key: string): { map: Ref<Record<string, string>>; of: (room: string) => string | undefined; set: (room: string, path: string | undefined) => void } {
  const map = storedRef<Record<string, string>>(key, readStored(key, {}, isPathMap), false, isPathMap)
  return {
    map,
    of: (room) => map.value[room],
    set: (room, path) => {
      const next = { ...map.value }
      if (path) next[room] = path
      else delete next[room]
      map.value = next
    },
  }
}
