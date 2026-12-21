import { cleanPlace, placeList, PLACES_KEY, ROOM_PLACES_KEY, withPlace, withRoomPlace } from '@shared/agent/places'
import { isRecord, storedRef } from '../storedRef'
import { roomPaths } from './roomPaths'

/**
 * The computer's folders at hand in the agent panel (pinned), and each chat's folders (its agent reads there). Kept on
 * this computer: paths of its disk mean nothing elsewhere.
 */
export const places = storedRef<string[]>(PLACES_KEY, [])
export const setPlacePinned = (path: string, on: boolean): void => void (places.value = withPlace(places.value, path, on))

// (an older version kept one path per chat: read as a list of one)
const isRoomPlaces = (v: unknown): v is Record<string, string[] | string> => isRecord(v)
const roomPlaces = roomPaths<string[] | string>(ROOM_PLACES_KEY, isRoomPlaces)
/** A chat's folders (none — the agent reads no files of the computer); the first — where Claude Code works. */
export const placesOf = (room: string): string[] => placeList(roomPlaces.of(room))
/** A chat's first folder (the panel groups the chats by it). */
export const placeOf = (room: string): string | undefined => placesOf(room)[0]

/** A folder pinned too, to be at hand. */
const pinOnce = (p: string) => !places.value.some((x) => x.toLowerCase() === p.toLowerCase()) && setPlacePinned(p, true)
/** A chat given exactly these folders (none — no folder at all). */
export function setRoomPlaces(room: string, list: readonly string[]): void {
  const clean = list.map(cleanPlace).reduce<string[]>((out, p) => withRoomPlace(out, p, true), [])
  clean.forEach(pinOnce)
  roomPlaces.set(room, clean.length ? clean : undefined)
}
/** One folder of a chat's put in (at the end) or taken out. */
export const setRoomPlace = (room: string, path: string, on: boolean): void => setRoomPlaces(room, withRoomPlace(placesOf(room), path, on))
