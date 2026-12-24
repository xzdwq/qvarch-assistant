import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { withLf } from '../../shared/textSplice'
import { UNTITLED_NOTE } from '../../shared/vault'

/** The text being saved, kept whole beside its note until the note is written (`.tmp`: the watcher and tree skip it). */
const sideOf = (file: string) => `${file}.tmp`

/**
 * The vault's files on disk: a vault path ("/" separated, relative) ↔ the file, nothing outside the vault; texts read
 * through a cache by mtime (search does not re-read unchanged files); what we wrote ourselves remembered (the watcher
 * does not report our own saves as outside changes).
 */
export class VaultFiles {
  /** path → text and mtime. */
  private cache = new Map<string, { mtime: number; text: string }>()
  /** path → the text we wrote, with the file's time and size right after. */
  private own = new Map<string, { text: string; mtime: number; size: number }>()

  constructor(readonly root: string) {}

  /** A vault path → the file on disk; nothing outside the vault. */
  abs(rel: string): string {
    const clean = String(rel ?? '').replace(/\\/g, '/').replace(/^\/+/, '')
    const file = resolve(this.root, clean)
    if (file !== this.root && !file.startsWith(this.root + sep)) throw new Error('Недопустимый путь')
    return file
  }
  /** A file on disk → its vault path. */
  rel(file: string): string {
    return relative(this.root, file).split(sep).join('/')
  }

  /** A note's text, its line ends `\n` (a file made elsewhere may have `\r\n`: it is rewritten only when it is edited). */
  read(rel: string): string {
    const file = this.abs(rel)
    this.recover(file)
    const st = statSync(file)
    const c = this.cache.get(rel)
    if (c && c.mtime === st.mtimeMs) return c.text
    const text = withLf(readFileSync(file, 'utf8'))
    this.cache.set(rel, { mtime: st.mtimeMs, text })
    return text
  }

  write(rel: string, text: string): void {
    const file = this.abs(rel)
    mkdirSync(dirname(file), { recursive: true })
    // (no stamp until written: a check meanwhile compares the text)
    this.own.set(rel, { text, mtime: -1, size: -1 })
    // in place: a temp file + rename would make a new file each time — and lose its creation date. The new text is
    // kept whole beside it first (itself written whole): a write cut short in place is put right on the next read
    const side = sideOf(file)
    writeFileSync(`${side}.part.tmp`, text, 'utf8')
    renameSync(`${side}.part.tmp`, side)
    writeFileSync(file, text, 'utf8')
    rmSync(side, { force: true })
    const st = statSync(file)
    this.own.set(rel, { text, mtime: st.mtimeMs, size: st.size })
    this.cache.set(rel, { mtime: st.mtimeMs, text: withLf(text) })
  }
  /** What the file has now, when it is not `was` (changed outside; the watcher may not have told yet); as it was, or gone — undefined. */
  changedSince(rel: string, was: string): string | undefined {
    if (!existsSync(this.abs(rel))) return undefined
    const now = this.read(rel)
    return now === was ? undefined : now
  }
  /** A save that did not finish(the app or the computer went down): the note gets the text that was being saved. */
  private recover(file: string): void {
    const side = sideOf(file)
    if (!existsSync(side)) return
    writeFileSync(file, readFileSync(side, 'utf8'), 'utf8')
    rmSync(side, { force: true })
  }

  /** The cached texts of a path and everything under it forgotten (moved / deleted). */
  forgetUnder(rel: string): void {
    for (const k of [...this.cache.keys()]) if (k === rel || k.startsWith(rel + '/')) this.cache.delete(k)
  }
  /** One path's cached text forgotten (changed outside), our last save too: the file put back to it later is a change again. */
  forget(rel: string): void {
    this.cache.delete(rel)
    this.own.delete(rel)
  }
  /**
   * Is the file on disk what we wrote ourselves (then a change seen there is our own save)? Its time and size as we
   * left them — yes without reading it; else its text is compared.
   */
  isOwnText(rel: string): boolean {
    const mine = this.own.get(rel)
    if (mine === undefined) return false
    try {
      const file = this.abs(rel)
      const st = statSync(file)
      if (st.mtimeMs === mine.mtime && st.size === mine.size) return true
      return readFileSync(file, 'utf8') === mine.text
    } catch {
      // gone — a change
      return false
    }
  }
  /** Is the file on disk, by its time and size, just as our last save left it (no reading)? */
  isOwnSave(rel: string): boolean {
    const mine = this.own.get(rel)
    if (mine === undefined) return false
    const st = statSync(this.abs(rel), { throwIfNoEntry: false })
    return !!st && st.mtimeMs === mine.mtime && st.size === mine.size
  }

  /** A free file in `dir`: `want + ext`, else `want 2 + ext`, `want 3 + ext`… */
  freeFile(dir: string, want: string, ext: string): string {
    let n = 1
    let file = join(dir, want + ext)
    while (existsSync(file)) file = join(dir, `${want} ${++n}${ext}`)
    return file
  }
}

/** A file name without what Windows does not allow. */
export function cleanName(s: string): string {
  return s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120) || UNTITLED_NOTE
}
