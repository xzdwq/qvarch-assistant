/**
 * An AI agent's work in a page of the built-in browser: what main asks the page's preload (find an element, read the
 * page, watch what an action changes, scroll, wait) and what it answers. The real input (mouse, keys) is main's — by
 * the DevTools protocol, as a person's: the page only says where its elements are.
 */

/** A page read at most, characters (main gives it in parts by `offset`). */
export const PAGE_READ_MAX = 200_000
/** Records an `each` read gives at most. */
export const PAGE_EACH_MAX = 60
/** One record's text at most, characters. */
export const PAGE_RECORD_MAX = 2000
/** Rows of a table read at most (the rest counted). */
export const PAGE_TABLE_ROWS = 100
/** Alike blocks in a row that make a group worth reading one by one (`each`). */
export const PAGE_GROUP_MIN = 3

/** Where a scroll goes: to an end, or a screen down / up. */
export const SCROLL_TO = ['bottom', 'top', 'down', 'up'] as const
export type ScrollTo = (typeof SCROLL_TO)[number]

/** Main → page: what to do (a locator — as page_look writes it, or plain text on the page). */
export type PageAgentCmd =
  /** Whether the page answers at all (busy with a script, it does not). */
  | { op: 'here' }
  /** The page (or a part: `within`) as structured text; `each` — the elements found, one record each. */
  | { op: 'read'; within?: string; each?: string }
  /** An element brought into view: where to point at it (its middle), and what covers it there, if anything. */
  | { op: 'target'; locator: string }
  /** An element focused, its text selected to be replaced (`keep` — left as it is); a <select> — its option `choose` picked instead. */
  | { op: 'focus'; locator: string; choose?: string; keep?: boolean }
  /** What the page shows now kept (`id`), to tell later what an action changed. */
  | { op: 'mark'; id: string }
  /** The page settled since the mark (DOM quiet `quietMs`, no new busy sign; at most `maxMs`): what changed. */
  | { op: 'changes'; id: string; quietMs: number; maxMs: number; target?: string }
  /** The page (or the element's scroll box) scrolled; with a locator and no `to` — the element brought into view. */
  | { op: 'scroll'; locator?: string; to?: ScrollTo }
  /** Until a text / an element is there (or gone, `gone`), at most `maxMs`. */
  | { op: 'wait'; text?: string; locator?: string; gone: boolean; maxMs: number }
export type PageAgentOp = PageAgentCmd['op']

/** Where an element is pointed at (CSS px of the viewport) and what it is; `covered` — what lies over it there. */
export interface PageTarget {
  x: number
  y: number
  what: string
  covered?: string
}
/** A layer of the page (a dialog, a menu, a hint, a message): what it is, its text, its items, its locator. */
export interface PageLayer {
  kind: string
  name: string
  text: string
  items?: string[]
  loc: string
}
/** What an action changed, by the page's own account (main adds the network's). */
export interface PageChanges {
  /** The DOM became quiet in time (else — given up at the limit: the page still moves). */
  settled: boolean
  url?: string
  title?: string
  appeared: PageLayer[]
  gone: Array<Pick<PageLayer, 'kind' | 'name'>>
  /** Elements opened / closed (aria-expanded). */
  toggled: Array<{ what: string; open: boolean }>
  /** The new text out of the layers: its first pieces, and how much there is. */
  added: string[]
  addedChars: number
  removedChars: number
  /** Where the focus went (it moved). */
  focus?: string
  /** The target's own hint: its `title` (the browser's tooltip — not in the DOM) or the text it is described by. */
  hint?: string
}
/** A scroll done: what scrolled, where it is now. */
export interface PageScrolled {
  where: string
  top: number
  height: number
  view: number
  atStart: boolean
  atEnd: boolean
}

/** The page's answer to each command. */
export interface PageAgentAnswers {
  here: { ok: true }
  read: { text: string }
  target: PageTarget
  focus: { what: string; chose?: string }
  mark: { ok: true }
  changes: PageChanges
  scroll: PageScrolled
  wait: { ok: boolean; ms: number }
}
export type PageAgentAnswer<O extends PageAgentOp> = PageAgentAnswers[O] | { error: string }
