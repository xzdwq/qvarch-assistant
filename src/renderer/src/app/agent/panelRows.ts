import type { ChatRoom } from '@shared/transport/chat'
import { APP_SECTION_LABEL } from '@shared/appSections'
import { placeName } from '@shared/agent/places'
import { bindBadge, chatSection, chatTimeFor, DATE_GROUP_LABEL, dateGroup, PANEL_GROUPING_LOOK, type PanelGrouping, type PanelSort, type RowBadge } from '@shared/agent/panelList'
import { isPinned, ownChatIds } from '@renderer/lib/ownChats'
import { placeOf, placesOf } from '@renderer/lib/agent/places'
import { boundOf, homeOf } from '@renderer/lib/agent/roomDocs'
import { keptSection } from '@renderer/lib/agent/roomSections'
import { isLocal } from '@renderer/lib/localChatRooms'
import { homeless } from '@nb/workspace/treeFacts'

/**
 * The agent panel's rows of every chat: how each is grouped (its first folder of the computer, the section it was
 * started from), what it is bound to (its notes and notebook folders, its folders of the computer), whether it is lost.
 */

/** A chat of one's own (made in the panel or kept here): it lives in no note by design. */
const isOwn = (r: ChatRoom) => ownChatIds.value.has(r.id) || isLocal(r.id)
/** A chat that lives in a note (found in the notebook here, or a note's by what the server says). */
const inNote = (r: ChatRoom) => !!homeOf(r.id) || (!isOwn(r) && !homeless(r))

/** The group of a chat by each grouping ('' — none); the days — by the time the list is sorted by. */
const GROUP_OF: Record<PanelGrouping, ((sort: PanelSort) => (r: ChatRoom) => string) | undefined> = {
  // («today» taken each time the list is made: the rooms change — it is made anew, as the rows' dates are)
  dates: (sort) => (r) => DATE_GROUP_LABEL[isPinned(r.id) ? 'pinned' : dateGroup(chatTimeFor(r, sort), new Date())],
  places: () => (r) => {
    const p = placeOf(r.id)
    return p ? placeName(p) : ''
  },
  sections: () => (r) => {
    const s = chatSection(r, inNote(r), keptSection(r.id))
    return s ? APP_SECTION_LABEL[s] : ''
  },
  none: undefined,
}
export const panelGroupOf = (g: PanelGrouping, sort: PanelSort): ((r: ChatRoom) => string) | undefined => GROUP_OF[g]?.(sort)
export const noneHeadOf = (g: PanelGrouping): string => PANEL_GROUPING_LOOK[g].none

/** A chat lost: not one's own, yet in none of one's notes. */
export const lostInPanel = (r: ChatRoom): boolean => !isOwn(r) && homeless(r)

const noteTitle = (p: string) => (p.split('/').at(-1) ?? p).replace(/\.md$/i, '')
const folderTitle = (p: string) => `${p.split('/').at(-1) ?? p}/`
/** What a row shows a chat bound to: its notes (and notebook folders), its folders of the computer. */
export function chatBadges(r: ChatRoom): RowBadge[] {
  const b = boundOf(r.id)
  const docs = bindBadge([...(b.home ? [b.home] : []), ...b.docs].map(noteTitle).concat(b.folders.map(folderTitle)))
  const places = bindBadge(placesOf(r.id).map(placeName))
  return [...(docs ? [{ icon: 'note', what: 'Документы чата', badge: docs }] : []), ...(places ? [{ icon: 'folder', what: 'Папки компьютера', badge: places }] : [])]
}
