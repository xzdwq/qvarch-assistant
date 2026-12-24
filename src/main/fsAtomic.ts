import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

/**
 * The app's own files on disk, written so a crash never leaves half of one: a temporary file first, then renamed
 * over the old one. A file that is broken or could not be read is set aside (never overwritten by defaults).
 */

/** A file held for a moment by another program (an antivirus, a sync client): tried again after these pauses, ms. */
const RETRY_PAUSES_MS = [10, 30, 60]
/** A tenth of a second at most in all, and only when the file is refused: the callers are synchronous. */
function pause(ms: number): void {
  const end = performance.now() + ms
  while (performance.now() < end);
}
const codeOf = (e: unknown): string | undefined => (e as NodeJS.ErrnoException).code

/** `act` done, tried again a few times while it fails; its last error thrown. */
function insist<T>(act: () => T): T {
  for (const ms of RETRY_PAUSES_MS) {
    try {
      return act()
    } catch (e) {
      // not there — waiting changes nothing
      if (codeOf(e) === 'ENOENT') throw e
      pause(ms)
    }
  }
  return act()
}

/** Files that are there but could not be read: what they hold is not known to the app — kept when written anew. */
const unread = new Set<string>()
/** Moved to `<file>.<why>-<time>` — kept for a recovery by hand. */
function setAside(file: string, why: 'bad' | 'unread'): string {
  const to = `${file}.${why}-${new Date().toISOString().replace(/[:.]/g, '-')}`
  insist(() => renameSync(file, to))
  return to
}

/** Written whole or not at all. */
export function writeAtomic(file: string, data: string | Buffer): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, data, typeof data === 'string' ? 'utf8' : undefined)
  // (still held — the write is refused, the file stays)
  if (unread.has(file) && existsSync(file)) console.error(`[fs] an unread file set aside: ${setAside(file, 'unread')}`)
  insist(() => renameSync(tmp, file))
  unread.delete(file)
}

/** A value written as JSON, whole or not at all. */
export const writeJsonAtomic = (file: string, value: unknown, indent?: number): void => writeAtomic(file, JSON.stringify(value, null, indent))

/**
 * The same from a timer or on the way out, where a throw would be an uncaught error of main: a refusal (the file
 * locked by an antivirus, the disk full) is logged; the next save tries again. False — not written.
 */
export function writeJsonQuietly(file: string, value: unknown, indent?: number): boolean {
  try {
    writeJsonAtomic(file, value, indent)
    return true
  } catch (e) {
    console.error(`[fs] could not write ${file}`, e)
    return false
  }
}

/** A file that is there but cannot be read now (held by another program). */
export class FileUnreadable extends Error {
  constructor(file: string, cause: unknown) {
    super(`Файл не читается — возможно, его держит другая программа: ${file} (${codeOf(cause) ?? cause}). Он не изменён; повторите чуть позже.`)
  }
}

/** A JSON file read (none yet — undefined); one that cannot be read now — FileUnreadable. For what is read to be changed and written back. */
export function readJsonOrThrow<T>(file: string): T | undefined {
  let text: string
  try {
    text = insist(() => readFileSync(file, 'utf8'))
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return undefined
    unread.add(file)
    throw new FileUnreadable(file, e)
  }
  unread.delete(file)
  try {
    return JSON.parse(text) as T
  } catch (e) {
    try {
      console.error(`[fs] broken JSON set aside: ${setAside(file, 'bad')}`, e)
    } catch {
      // could not be set aside — still read as empty; the caller's next save sets it aside
      unread.add(file)
    }
    return undefined
  }
}

/**
 * A JSON file read (none yet — undefined). One that is broken or cannot be read now also reads as undefined — the
 * caller falls back to its defaults, and the file is set aside before they are written over it.
 */
export function readJsonFile<T>(file: string): T | undefined {
  try {
    return readJsonOrThrow<T>(file)
  } catch (e) {
    console.error(`[fs] could not read ${file}`, e)
    return undefined
  }
}
