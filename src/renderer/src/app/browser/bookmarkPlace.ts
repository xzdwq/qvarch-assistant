import { storedRef } from '../../lib/storedRef'

/** What the «where to save» tree remembers between bookmarks (and restarts). */

/** The folders left shut in the tree (their ids). */
export const shutFolders = storedRef<string[]>('qa.bookmarks.shut', [])
/** The folder the last new bookmark went to ('' — the bar): the next one is offered it. */
export const lastFolder = storedRef('qa.bookmarks.lastFolder', '')
