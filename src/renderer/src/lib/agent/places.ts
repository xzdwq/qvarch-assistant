import { cleanPlace, PLACES_KEY, ROOM_PLACES_KEY, withPlace } from '@shared/agent/places'
import { storedRef } from '../storedRef'
import { roomPaths } from './roomPaths'

/**
 * The computer's folders at hand in the agent panel (pinned), and each chat's folder (its agent reads there). Kept on
 * this computer: paths of its disk mean nothing elsewhere.
 */
export const places = storedRef<string[]>(PLACES_KEY, [])
export const setPlacePinned = (path: string, on: boolean): void => void (places.value = withPlace(places.value, path, on))

const roomPlaces = roomPaths(ROOM_PLACES_KEY)
/** Each chat's folder (the panel groups the chats by it). */
export const placesOfRooms = roomPlaces.map
/** A chat's folder (none — the agent reads no files of the computer). */
export const placeOf = roomPlaces.of
/** A chat given a folder (pinned too, to be at hand), or none. */
export function setRoomPlace(room: string, path: string | undefined): void {
  const p = path ? cleanPlace(path) : undefined
  if (p && !places.value.some((x) => x.toLowerCase() === p.toLowerCase())) setPlacePinned(p, true)
  roomPlaces.set(room, p)
}
