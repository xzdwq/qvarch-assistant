import { renameSync, rmSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { writeJsonQuietly } from '../fsAtomic'

/**
 * A service's JSON file written in the background: the disk is not waited for by main. Many changes — one write (a page
 * changing all the time does not put it off); one write at a time, the last state always written last; the app quitting
 * writes at once what is not on the disk yet (`flush`).
 */
export class JsonFile {
  private timer?: NodeJS.Timeout
  /** When the write waited for is due. */
  private due = Infinity
  /** Changed since the last write was taken. */
  private dirty = false
  private writing = false
  /** Goes up when the file is written past the background write: what that one holds is old by then. */
  private round = 0

  constructor(
    private readonly file: string,
    /** What the file holds now (undefined — nothing to write). */
    private readonly value: () => unknown,
    private readonly indent?: number,
  ) {}

  /** Changed: written in `ms` at the latest (a sooner write already waited for stays). */
  soon(ms: number): void {
    this.dirty = true
    const due = Date.now() + ms
    if (due >= this.due) return
    clearTimeout(this.timer)
    this.due = due
    this.timer = setTimeout(() => void this.write(), ms)
  }
  /** What is not on the disk yet written before this returns (the app quits). */
  flush(): void {
    clearTimeout(this.timer)
    this.due = Infinity
    if (!this.dirty && !this.writing) return
    this.round++
    this.dirty = false
    const v = this.value()
    if (v !== undefined && !writeJsonQuietly(this.file, v, this.indent)) this.dirty = true
  }

  private async write(): Promise<void> {
    this.due = Infinity
    // (the write going on looks for changes when it ends)
    if (this.writing || !this.dirty) return
    const v = this.value()
    this.dirty = false
    if (v === undefined) return
    this.writing = true
    const round = this.round
    // (a name of its own: a flush meanwhile writes its own temporary file)
    const tmp = `${this.file}.next`
    try {
      await writeFile(tmp, JSON.stringify(v, null, this.indent), 'utf8')
      if (round === this.round) renameSync(tmp, this.file)
      else rmSync(tmp, { force: true })
    } catch (e) {
      // (locked for a moment, the disk full: tried again)
      console.error(`[fs] could not write ${this.file}`, e)
      if (round === this.round) this.dirty = true
    } finally {
      this.writing = false
      if (this.dirty) this.soon(RETRY_MS)
    }
  }
}
/** The next write after one that went on meanwhile, or failed, ms. */
const RETRY_MS = 1000
