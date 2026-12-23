import { linkRefOf, type LinkKind, type NoteLinkRef } from '../notebook/links'

/**
 * What an agent's turn touched, call by call: the document and its sections, its memory, other notes, tasks, events,
 * pages, searches, components run, the work tracked — read, written, run, searched. Each tool says what its call
 * touches (its own `touches`); a tool that says nothing — the tool itself. The journal keeps them; the graph of
 * «ИИ в документе» is drawn from them.
 */
export const TOUCH_KINDS = ['doc', 'section', 'memory', 'note', 'folder', 'component', 'jira', 'event', 'web', 'file', 'search', 'chat', 'work', 'guide', 'tool'] as const
export type TouchKind = (typeof TOUCH_KINDS)[number]
export const TOUCH_OPS = ['read', 'write', 'run', 'search'] as const
export type TouchOp = (typeof TOUCH_OPS)[number]

export interface Touch {
  kind: TouchKind
  op: TouchOp
  /** What it is, to go to: a note's path (`path#Раздел` — a part of it), a link's address, a search's words. */
  ref: string
  label: string
  ok: boolean
  /** The call's number in the turn (from 0). */
  step: number
  tool: string
  /** The call took its note away (deleted, moved): the turn is not written into that note's journal. */
  gone?: boolean
}
/** The calls kept per turn at most. */
export const TOUCHES_MAX = 60

type Args = Record<string, unknown>
export type Seen = Omit<Touch, 'ok' | 'step' | 'tool'>
const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
/** A note's path as the tools take it (a name alone — a note in the top). */
const notePath = (p: string) => (/\.(md|qboard)$/i.test(p) ? p : `${p}.md`).replace(/^\/+/, '')
const noteName = (p: string) => (p.split('/').pop() ?? p).replace(/\.(md|qboard)$/i, '')
const note = (op: TouchOp, path: string): Seen[] => (path ? [{ kind: 'note', op, ref: notePath(path), label: noteName(path) }] : [])
const cut = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n)}…` : t)

/** Each kind of link — what reading it touches. */
const LINKED: Record<LinkKind, (l: NoteLinkRef) => Seen> = {
  note: (l) => ({ kind: l.kind === 'note' && l.section ? 'section' : 'note', op: 'read', ref: `${notePath(l.target)}${l.kind === 'note' && l.section ? `#${l.section}` : ''}`, label: l.kind === 'note' && l.section ? `${noteName(l.target)} · ${l.section}` : noteName(l.target) }),
  file: (l) => ({ kind: 'file', op: 'read', ref: l.target, label: noteName(l.target) }),
  jira: (l) => ({ kind: 'jira', op: 'read', ref: l.target, label: ('label' in l && l.label) || l.target.split('/').pop() || l.target }),
  event: (l) => ({ kind: 'event', op: 'read', ref: l.target, label: ('label' in l && l.label) || 'событие' }),
  doc: (l) => ({ kind: 'note', op: 'read', ref: l.target, label: ('label' in l && l.label) || 'общая заметка' }),
  web: (l) => ({ kind: 'web', op: 'read', ref: l.target, label: cut(l.target.replace(/^https?:\/\//, ''), 40) }),
  chat: (l) => ({ kind: 'chat', op: 'read', ref: l.target, label: ('label' in l && l.label) || 'чат' }),
}
const jiraKey = (k: string): Seen[] => (k ? [{ kind: 'jira', op: 'read', ref: `qvarch://jira/${k}`, label: k }] : [])

/** What a tool says its call touches (`doc` — the document the turn is in): its own field, `touches`. */
export type ToolTouches = (a: Args, doc: string) => Seen[]
/** The words a tool's `touches` is said in. */
/**
 * A note or folder moved / renamed: where it was — gone, where it is now — written (the turn's notes followed there;
 * no folder — the same one, no name — the same name, the extension kept).
 */
function moved(from: string, folder: string | undefined, name: string): Seen[] {
  if (!from) return []
  const ext = /\.(md|qboard)$/i.exec(from)?.[0] ?? ''
  const dir = folder === undefined ? from.split('/').slice(0, -1).join('/') : folder.replace(/^\/+|\/+$/g, '')
  const to = [dir, `${name.replace(/\.(md|qboard)$/i, '') || noteName(from)}${ext}`].filter(Boolean).join('/')
  return [...note('write', from).map((t) => ({ ...t, gone: true })), ...note('write', to)]
}
export const TOUCH = { s, note, notePath, noteName, cut, jiraKey, linkRefOf, linked: LINKED, moved }

/** Each tool — what a call of it touches (`doc` — the document the turn is in). */

/** What one call touched (a tool that says nothing — the tool itself). */
export function touchesOf(tool: { name: string; touches?: ToolTouches }, args: Args, doc: string, ok: boolean, step: number): Touch[] {
  const seen = tool.touches ? tool.touches(args, doc) : [{ kind: 'tool' as const, op: 'run' as const, ref: tool.name, label: tool.name }]
  return seen.map((t) => ({ ...t, label: t.label || t.ref || tool.name, ok, step, tool: tool.name }))
}
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
export const isTouch = (x: unknown): x is Touch =>
  isObj(x) && (TOUCH_KINDS as readonly unknown[]).includes(x.kind) && (TOUCH_OPS as readonly unknown[]).includes(x.op) && typeof x.ref === 'string' && typeof x.label === 'string' && typeof x.step === 'number'

/** What a write of these kinds changes: a note (its part, its component) — its path before `#`. */
const NOTE_WRITE_KINDS = new Set<TouchKind>(['doc', 'section', 'note', 'component'])
/**
 * The notes a turn created or changed (done, not failed), each once, in the step order: one deleted or moved away after
 * — not (a moved one is there under its new path) — their journals get the turn, the chat gets them.
 */
export function notesWritten(touches: readonly Touch[]): string[] {
  const out = new Set<string>()
  for (const t of touches) if (t.ok && t.op === 'write' && NOTE_WRITE_KINDS.has(t.kind)) (t.gone ? out.delete(t.ref.split('#')[0]) : out.add(t.ref.split('#')[0]))
  out.delete('')
  return [...out]
}
