import type { LastUse } from '../../shared/ssh/lastUse'

/** Work that goes on again this soon did not end (the next file of a queue, a tab started anew). */
const PAUSE_MS = 5000

interface Work {
  /** What the person has open there: tabs, transfers, commands, forwards. */
  open: number
  /** When the last of it closed (told once the pause is over). */
  closedAt?: number
  timer?: NodeJS.Timeout
}
/** Where the times are kept. */
export interface LastUses {
  lastUse(id: string): LastUse | undefined
  keepLastUse(id: string, use: LastUse): void
}

/**
 * When the person works on each server: its start is kept at once (the app may crash), its end — when the last thing
 * open there closed or the connection went, never when an idle connection is closed later.
 */
export class WorkLog {
  private readonly works = new Map<string, Work>()

  constructor(
    private readonly uses: LastUses,
    /** The times, or what is active now, changed. */
    private readonly changed: () => void,
  ) {}

  active(id: string): boolean {
    return this.works.has(id)
  }
  /** The person's sign-in to the server succeeded. */
  signedIn(id: string): void {
    this.uses.keepLastUse(id, { from: Date.now() })
    this.changed()
  }
  opened(id: string): void {
    const w = this.works.get(id)
    if (w) {
      clearTimeout(w.timer)
      w.closedAt = undefined
      w.open++
      return
    }
    this.works.set(id, { open: 1 })
    // (work begun again on a connection that stayed)
    const last = this.uses.lastUse(id)
    if (!last || last.to !== undefined) this.uses.keepLastUse(id, { from: Date.now() })
    this.changed()
  }
  closed(id: string): void {
    const w = this.works.get(id)
    if (!w || --w.open > 0) return
    w.closedAt = Date.now()
    w.timer = setTimeout(() => this.over(id), PAUSE_MS)
  }
  /** The connection is gone (or the pause is over): the work on it ended. */
  over(id: string): void {
    const w = this.works.get(id)
    if (!w) return
    clearTimeout(w.timer)
    this.works.delete(id)
    const from = this.uses.lastUse(id)?.from
    if (from !== undefined) this.uses.keepLastUse(id, { from, to: w.closedAt ?? Date.now() })
    this.changed()
  }
}
