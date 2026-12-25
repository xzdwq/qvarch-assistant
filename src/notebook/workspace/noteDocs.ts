import { reactive } from 'vue'
import { mergeText, type MergedText } from '@shared/textMerge'
import { withLf } from '@shared/textSplice'
import { retryDelay } from '@shared/transport/constants'
import { isSafePath } from '@shared/safe/safePath'
import { isBoard } from '@shared/whiteboard'
import { remoteError } from '../../shared/remoteError'
import { syncMediaFiles } from './noteMedia'
import { keepOutside } from './outsideCopy'

/**
 * The open documents: one per path, whatever number of panes show it; typed text kept in memory at once and
 * written to disk shortly after the last key (autosave). A file changed outside meanwhile is brought together with
 * what was typed — never written over.
 */
export interface Doc {
  text: string
  /** What is on disk, as last read or written: the text typed since is made from it (text ≠ saved → a save is pending). */
  saved: string
  loaded: boolean
  error?: string
}
export const docs = reactive(new Map<string, Doc>())

/**
 * The safe's documents (safeDocs): their components ask for their text by the path, as a note's — but they are never
 * among `docs`, so nothing that goes through the notes (the tree, sharing, the AI, links) meets them.
 */
export interface SafeDocSource {
  of(path: string): Doc | undefined
  setText(path: string, text: string): void
}
let safeSource: SafeDocSource | undefined
export const setSafeDocSource = (s: SafeDocSource): void => void (safeSource = s)
/** A locked one, as its components see it: nothing, never read. */
const LOCKED: Doc = Object.freeze({ text: '', saved: '', loaded: false })
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const SAVE_MS = 350

/** Each document's first read from disk (resolved when it is in, or failed). */
const reads = new Map<string, Promise<void>>()
/** The document of a path (read from disk the first time it is asked for). */
export function doc(path: string): Doc {
  if (isSafePath(path)) return safeSource?.of(path) ?? LOCKED
  let d = docs.get(path)
  if (!d) {
    docs.set(path, { text: '', saved: '', loaded: false })
    d = docs.get(path)!
    const read = window.qa
      .vaultRead(path)
      .then((t) => {
        // typed into it before it loaded (a brand new note) — keep that
        if (!d!.loaded && d!.text === '') d!.text = t
        d!.saved = t
        d!.loaded = true
        if (d!.text !== t) void save(path)
      })
      .catch((e: Error) => {
        // never shown as an empty note: typing into it would be saved over the real file
        d!.error = remoteError(e)
      })
    reads.set(path, read)
  }
  return d
}
/** The document once it is read (for those that work in a note not open: the AI, a recording); unreadable — an error. */
export async function loadedDoc(path: string): Promise<Doc> {
  // (whoever works in notes from outside — the AI, a schedule, a link — never in the safe)
  if (isSafePath(path)) throw new Error('Документ под ПИН доступен только в своём окне')
  const open = docs.has(path)
  const d = doc(path)
  await reads.get(path)
  if (d.loaded) return d
  // (asked for here only: not kept as an unreadable one)
  if (!open) forgetUnder(path)
  throw new Error(`Заметка «${path}»: ${d.error ?? 'не прочитана'}`)
}
/** A note that could not be read — asked for again (what was typed meanwhile is kept, as for a new note). */
export function reloadDoc(path: string): void {
  const d = docs.get(path)
  if (!d || d.loaded) return
  docs.delete(path)
  reads.delete(path)
  doc(path).text = d.text
}

/** A save of a path a while later (instead of the one waiting). */
function saveLater(path: string, wait = SAVE_MS): void {
  clearTimeout(timers.get(path))
  timers.set(path, setTimeout(() => void save(path), wait))
}
/** Typed: kept in memory at once, written to disk shortly after the last key (its line ends — `\n`, as the editor's). */
export function setText(path: string, raw: string): void {
  if (isSafePath(path)) return safeSource?.setText(path, withLf(raw))
  const d = doc(path)
  const text = withLf(raw)
  if (d.text === text) return
  d.text = text
  saveLater(path)
}
/**
 * A note changed by the app itself (whether it is open or not): its text now — what was just typed included — gives the
 * new one, written at once.
 */
export async function editNote(path: string, make: (text: string) => string): Promise<void> {
  const d = await loadedDoc(path)
  setText(path, make(d.text))
  await save(path)
}
/** What is done with a path's file, one after another (two saves at once would compare media against a stale text). */
const working = new Map<string, Promise<void>>()
function inTurn(path: string, work: () => Promise<void>): Promise<void> {
  const next = (working.get(path) ?? Promise.resolve()).catch(() => undefined).then(work)
  working.set(path, next)
  const done = () => void (working.get(path) === next && working.delete(path))
  next.then(done, done)
  return next
}
/** The saves of a path failed in a row (the next try waits longer). */
const fails = new Map<string, number>()
/** Written now (if anything is pending); the media it lost or got back follow. */
export function save(path: string): Promise<void> {
  clearTimeout(timers.get(path))
  timers.delete(path)
  return inTurn(path, () => writeDoc(path))
}
/** Times a save meets another text on the disk in a row, before it is left for later. */
const MEETS_MAX = 3
async function writeDoc(path: string): Promise<void> {
  const d = docs.get(path)
  if (!d?.loaded) return
  try {
    for (let meets = 0; d.text !== d.saved; ) {
      const text = d.text
      const before = d.saved
      const disk = await window.qa.vaultSave(path, text, before)
      if (disk !== undefined) {
        if (++meets > MEETS_MAX) throw new Error('Файл всё время меняет другая программа')
        await takeDisk(path, d, disk)
        continue
      }
      // an event mentioned (or no more): its link to this note follows
      if (text.includes('qvarch://event/') || before.includes('qvarch://event/')) void import('@renderer/lib/mentions').then((m) => m.refreshMentions(true))
      d.saved = text
      syncMediaFiles(before, text)
      break
    }
    d.error = undefined
    fails.delete(path)
  } catch (e) {
    d.error = remoteError(e)
    // tried again later and later, until it is written (typed again, renamed, deleted — that goes instead)
    if (docs.get(path) !== d || timers.has(path)) return
    fails.set(path, (fails.get(path) ?? 0) + 1)
    saveLater(path, retryDelay(fails.get(path)!))
  }
}
/**
 * The file has another text than the one this document's was made from (changed outside): with nothing typed since — it
 * is the text now; else the two are brought together (mergeText). What cannot be: the typed text stays, the disk's is
 * kept beside first — failing that, both stay as they are. The result is an unsaved text over the disk's.
 */
async function takeDisk(path: string, d: Doc, disk: string): Promise<void> {
  if (disk === d.saved) return
  let m = withDisk(path, d, disk)
  if (m.conflict && disk.trim()) {
    await keepOutside(path, disk)
    // (typed meanwhile)
    m = withDisk(path, d, disk)
  }
  d.saved = disk
  d.text = m.text
}
/** The document's text and the disk's together (a board's JSON is not put together by lines: one or the other). */
function withDisk(path: string, d: Doc, disk: string): MergedText {
  if (d.text === d.saved) return { text: disk, conflict: false }
  if (isBoard(path)) return { text: d.text, conflict: d.text !== disk }
  return mergeText(d.saved, d.text, disk)
}
/** An open document's file changed outside: read again, what was typed since the last save kept. Unreadable — an error. */
export async function rereadDoc(path: string): Promise<void> {
  await inTurn(path, async () => {
    const disk = await window.qa.vaultRead(path)
    const d = docs.get(path)
    if (!d) return
    // (it could not be read before)
    if (!d.loaded) return void (d.error && reloadDoc(path))
    await takeDisk(path, d, disk)
  })
  if (isDirty(path) && !timers.has(path)) saveLater(path)
}
/** A path is the note itself or a note inside the folder. */
const isUnder = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`)
/** Pending typing of a note / a folder's notes written now (before the files move or go). */
export const saveUnder = (dir: string) => Promise.all([...docs.keys()].filter((k) => isUnder(k, dir)).map(save)).then(() => undefined)
/** A note / a folder's notes gone: their documents forgotten, nothing pending written back. */
export function forgetUnder(dir: string): void {
  for (const k of [...docs.keys()].filter((k) => isUnder(k, dir))) {
    clearTimeout(timers.get(k))
    timers.delete(k)
    fails.delete(k)
    docs.delete(k)
    reads.delete(k)
  }
}
/** A document follows its note's new path (a pending save too, one that failed as well — it writes the new file). */
export function moveDoc(from: string, to: string): void {
  const d = docs.get(from)
  if (!d) return
  docs.delete(from)
  docs.set(to, d)
  const read = reads.get(from)
  reads.delete(from)
  if (read) reads.set(to, read)
  fails.delete(from)
  if (!timers.has(from) && !isDirty(to)) return
  clearTimeout(timers.get(from))
  timers.delete(from)
  saveLater(to)
}
/** What else is written with the notes (the shared documents' kept states — never older than their files). */
const withSaveAll: Array<() => Promise<void>> = []
export const onSaveAll = (fn: () => Promise<void>) => void withSaveAll.push(fn)
export async function saveAll(): Promise<void> {
  await Promise.all([...[...docs.keys()].map(save), ...withSaveAll.map((fn) => fn())])
}
window.addEventListener('beforeunload', () => void saveAll())
/** Has typing not yet on disk. */
export const isDirty = (path: string) => {
  const d = docs.get(path)
  return !!d && d.loaded && d.text !== d.saved
}
