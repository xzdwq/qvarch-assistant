import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { isTurnLogId, turnLogOf, TURN_LOGS_MAX, type TurnLog } from '../../shared/agent/turnLog'
import { readJsonFile, writeJsonQuietly } from '../fsAtomic'

/**
 * The turns' full records on this computer only (data/agent-turns/<turn>.json): what went to the model and what it
 * said, whole. The latest TURN_LOGS_MAX are kept.
 */
export class TurnLogStore {
  private readonly dir: string
  /** The records on disk, oldest first: the folder scanned once, then kept up to date by the saves. */
  private known?: Set<string>
  constructor(root: string) {
    this.dir = join(root, 'agent-turns')
  }

  /** A turn's record kept (the oldest beyond the limit removed). */
  save(log: TurnLog): void {
    const ok = turnLogOf(log)
    if (!ok) return
    mkdirSync(this.dir, { recursive: true })
    const known = this.knownFiles()
    if (!writeJsonQuietly(this.fileOf(ok.id), ok)) return
    // (written again — the newest now)
    const file = `${ok.id}.json`
    known.delete(file)
    known.add(file)
    this.prune(known)
  }

  /** A turn's record (none — this computer did not run it, or it is long gone). */
  get(id: string): TurnLog | undefined {
    if (!isTurnLogId(id)) return undefined
    return turnLogOf(readJsonFile(this.fileOf(id)))
  }

  private fileOf = (id: string) => join(this.dir, `${id}.json`)

  /** The records on disk by age (read from the folder on the first save only). */
  private knownFiles(): Set<string> {
    if (this.known) return this.known
    try {
      const files = readdirSync(this.dir).filter((f) => f.endsWith('.json'))
      const byAge = files.map((f) => ({ f, t: statSync(join(this.dir, f)).mtimeMs })).sort((a, b) => a.t - b.t)
      this.known = new Set(byAge.map((x) => x.f))
    } catch (e) {
      console.error('[agent] could not list turn logs', e)
      this.known = new Set()
    }
    return this.known
  }

  /** Only over the limit: the oldest removed (a file locked for a moment stays known — the next save tries again). */
  private prune(known: Set<string>): void {
    for (const f of known) {
      if (known.size <= TURN_LOGS_MAX) return
      try {
        unlinkSync(join(this.dir, f))
        known.delete(f)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') known.delete(f)
        else return console.error('[agent] could not prune turn logs', e)
      }
    }
  }
}
