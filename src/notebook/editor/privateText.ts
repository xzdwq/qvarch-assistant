import { Facet } from '@codemirror/state'

/**
 * A document of the safe: drawn by itself only. Nothing in it is looked up or linked — a link stays a link, never a
 * page's card (its address would be asked for and kept outside the document); no notes, tags, events, chats. Of the
 * components — only those that keep all they have in the document (their `safe`).
 */
export const privateText = Facet.define<boolean, boolean>({ combine: (v) => v.some(Boolean) })
