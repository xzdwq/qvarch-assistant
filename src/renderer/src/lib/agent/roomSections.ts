import type { AppSection } from '@shared/appSections'
import { isAppSection } from '../../app/sectionModules'
import { ROOM_SECTIONS_KEY } from '@shared/agent/panelList'
import { isRecord } from '../storedRef'
import { sectionNow } from './appContextSources'
import { roomPaths } from './roomPaths'

/**
 * The section each chat of one's own was started from (the panel groups its list by it): kept when the chat is made,
 * or — a chat made before — at its first message of the owner's. This computer only.
 */
const isSectionMap = (v: unknown): v is Record<string, AppSection> => isRecord(v) && Object.values(v).every(isAppSection)
const kept = roomPaths<AppSection>(ROOM_SECTIONS_KEY, isSectionMap)

/** The section a chat was started from, as kept (none — not known). */
export const keptSection = (room: string): AppSection | undefined => kept.of(room)
/** A chat's section kept, once: the one the person works in now. */
export function markRoomSection(room: string): void {
  if (!kept.of(room)) kept.set(room, sectionNow())
}
