/**
 * Places: folders of the computer (projects, documents) the person keeps at hand in the agent panel. A chat may be
 * given one: its agent reads there (only there, only its owner's call), Claude Code works in it; the person opens it in
 * the system's explorer or a terminal, starts a chat in it, drags its files into a message.
 */

import { sizeText } from '../sizeText'

/** The folders pinned in the panel (this computer: paths of its disk). */
export const PLACES_KEY = 'qa.agent.places'
/** Each chat's folders (room → paths, the first — where Claude Code works; a single path kept by older versions). */
export const ROOM_PLACES_KEY = 'qa.agent.roomPlaces'

/** A chat's folders as kept: a list, an older single path, or anything else (nothing). */
export function placeList(v: unknown): string[] {
  if (typeof v === 'string') return v ? [v] : []
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []
}
/** The folders with one put in (at the end) or taken out; the same folder (any case) — once. */
export function withRoomPlace(list: readonly string[], path: string, on: boolean): string[] {
  const p = cleanPlace(path)
  const rest = list.filter((x) => x.toLowerCase() !== p.toLowerCase())
  return on ? [...rest, p] : rest
}

/** What a folder lists at most (its first ones by name, folders first). */
export const PLACE_LIST_MAX = 400
/** A file read at most at once, characters (the rest — by `offset`). */
export const PLACE_READ_MAX = 60_000
/** A file larger than this is not read (a log, a dump — looked for in instead). */
export const PLACE_FILE_MAX = 20 * 1024 * 1024
/** Files found at most, and entries looked at at most, in one search. */
export const PLACE_FIND = { results: 200, visits: 30_000, depth: 16 } as const
/** Folders a search does not go into: version control and installed packages (made by tools, never the work). */
export const PLACE_FIND_SKIPS = ['.git', '.hg', '.svn', 'node_modules', '.venv', '__pycache__'] as const

/** A path as kept: trimmed, its separators as written, no trailing one (a drive's root keeps it: `C:\`). */
export function cleanPlace(path: string): string {
  const p = path.trim()
  return /^[A-Za-z]:[\\/]?$/.test(p) ? `${p.slice(0, 2)}\\` : p.replace(/[\\/]+$/, '') || p
}
/** A folder's name as shown: its last part (a drive — the drive). */
export function placeName(path: string): string {
  const p = cleanPlace(path)
  return p.split(/[\\/]/).filter(Boolean).at(-1) ?? p
}
/** The pinned folders after one was pinned (first) / unpinned. */
export const withPlace = (places: readonly string[], path: string, on: boolean): string[] => {
  const p = cleanPlace(path)
  const rest = places.filter((x) => x.toLowerCase() !== p.toLowerCase())
  return on ? [p, ...rest] : rest
}

/**
 * The folders a turn of the owner's may read: the chat's own ones, and the pinned ones the message names by path (put
 * in by «@» or written). A path not pinned gives nothing: the pinned list is what the person opened to the agent.
 */
export function turnPlaces(roomPlaces: readonly string[], pinned: readonly string[], text: string): string[] {
  const said = text.toLowerCase()
  const out: string[] = []
  for (const p of roomPlaces) if (!out.some((x) => x.toLowerCase() === p.toLowerCase())) out.push(p)
  for (const p of pinned) if (said.includes(p.toLowerCase()) && !out.some((x) => x.toLowerCase() === p.toLowerCase())) out.push(p)
  return out
}

/** A name as a search's pattern takes it: `*` — any letters, `?` — one; no wildcard — a part of the name. */
export function nameMatcher(pattern: string): (name: string) => boolean {
  const p = pattern.trim().toLowerCase()
  if (!p) return () => true
  if (!/[*?]/.test(p)) return (n) => n.toLowerCase().includes(p)
  const re = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`)
  return (n) => re.test(n.toLowerCase())
}

/** A folder's entry. */
export interface PlaceEntry {
  name: string
  dir: boolean
  /** A file's size, bytes. */
  size?: number
  /** Changed, ms. */
  mtime?: number
}
/** Entries in order: folders first, then by name as people sort (numbers as numbers). */
const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })
export const byPlaceOrder = (a: PlaceEntry, b: PlaceEntry): number => Number(b.dir) - Number(a.dir) || collator.compare(a.name, b.name)

/** A listing as the model reads it: a line each, folders marked with `/`, sizes of files. */
export function listingText(path: string, entries: readonly PlaceEntry[], more: number): string {
  const rows = entries.map((e) => (e.dir ? `${e.name}/` : `${e.name}${e.size !== undefined ? `  (${sizeText(e.size)})` : ''}`))
  return [`${path}:`, ...(rows.length ? rows : ['(пусто)']), ...(more > 0 ? [`… и ещё ${more}`] : [])].join('\n')
}
