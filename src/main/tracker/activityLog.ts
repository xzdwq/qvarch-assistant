import { rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { ACTIVITY_KEEP_DAYS, type ActivityEvent, type LoggedSource } from '../../shared/tracker/activity'
import { dayEnd, dayStart } from '../../shared/timeline'

/** The same note / run written down at most once in this time. */
const SAME_REF_MS = 5 * 60_000
/** How many recent refs are remembered before the stale ones are swept. */
const LAST_REFS_MAX = 500
const TITLE_MAX = 300

/**
 * What the person did that no other store keeps (data/activity.db): notes edited, blocks run, terminal commands, the
 * AI's turns — titles only. Kept ACTIVITY_KEEP_DAYS days; a source switched off in the settings is not written.
 */
export class ActivityLog {
  private db: DatabaseSync
  private readonly lastRef = new Map<string, number>()

  constructor(
    private readonly file: string,
    /** Whether a source is written now (the person's settings). */
    private readonly enabled: (s: LoggedSource) => boolean,
  ) {
    this.db = this.open()
  }

  private open(): DatabaseSync {
    try {
      return this.prepare(new DatabaseSync(this.file))
    } catch {
      // broken — anew (only the last days' titles are lost)
      rmSync(this.file, { force: true })
      return this.prepare(new DatabaseSync(this.file))
    }
  }
  private prepare(db: DatabaseSync): DatabaseSync {
    db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS events (at INTEGER NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL, ref TEXT);
      CREATE INDEX IF NOT EXISTS events_at ON events(at);`)
    return db
  }

  /** An event written down (its source on; the same note / run not again within 5 minutes). */
  add(source: LoggedSource, title: string, ref?: string, at = Date.now()): void {
    if (!this.enabled(source) || !title.trim()) return
    if (ref && (source === 'note' || source === 'run')) {
      const key = `${source}\n${ref}`
      if (at - (this.lastRef.get(key) ?? -Infinity) < SAME_REF_MS) return
      this.lastRef.set(key, at)
      // (only the last few minutes matter: the older ones dropped once there are many)
      if (this.lastRef.size > LAST_REFS_MAX) for (const [k, t] of this.lastRef) if (at - t >= SAME_REF_MS) this.lastRef.delete(k)
    }
    try {
      this.db.prepare('INSERT INTO events (at, source, title, ref) VALUES (?, ?, ?, ?)').run(at, source, title.trim().slice(0, TITLE_MAX), ref ?? null)
    } catch {
      // (the log is a help, never a failure of what was done)
    }
  }

  /** A day's events (YYYY-MM-DD, local). */
  day(day: string): ActivityEvent[] {
    const rows = this.db.prepare('SELECT at, source, title, ref FROM events WHERE at >= ? AND at < ? ORDER BY at').all(dayStart(day), dayEnd(day)) as Array<{ at: number; source: LoggedSource; title: string; ref: string | null }>
    return rows.map((r) => ({ at: r.at, source: r.source, title: r.title, ...(r.ref ? { ref: r.ref } : {}) }))
  }

  /** The days older than kept removed. */
  prune(now = Date.now()): void {
    this.db.prepare('DELETE FROM events WHERE at < ?').run(now - ACTIVITY_KEEP_DAYS * 864e5)
  }

  close(): void {
    this.db.close()
  }
}
