import { DatabaseSync, type StatementSync } from 'node:sqlite'
import type { DayData, LocalTask } from '../shared/types'

/**
 * SQLite storage (node:sqlite, built into Electron's Node — no native modules):
 *  days   — one row per day, the day as JSON (the app keeps working with whole days);
 *  tasks  — own tasks ("Задачи"), e.g. made from a note.
 */
export class Db {
  readonly db: DatabaseSync

  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL);
      -- the history's full-text index of an earlier version (nothing searched it any more)
      DROP TABLE IF EXISTS search;
    `)
  }

  close(): void {
    this.statements.clear()
    this.db.close()
  }

  /** Statements prepared once, on first use (by their SQL). */
  private readonly statements = new Map<string, StatementSync>()
  private sql(text: string): StatementSync {
    let s = this.statements.get(text)
    if (!s) this.statements.set(text, (s = this.db.prepare(text)))
    return s
  }

  // ---------- days ----------

  getDay(day: string): DayData | undefined {
    const row = this.sql('SELECT data FROM days WHERE day = ?').get(day) as { data: string } | undefined
    if (!row) return undefined
    try {
      return JSON.parse(row.data) as DayData
    } catch {
      return undefined
    }
  }

  putDay(d: DayData): void {
    this.sql('INSERT INTO days(day, data, updated) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET data = excluded.data, updated = excluded.updated').run(d.day, JSON.stringify(d), Date.now())
  }

  listDays(): string[] {
    return (this.sql('SELECT day FROM days ORDER BY day').all() as Array<{ day: string }>).map((r) => r.day)
  }

  // ---------- own tasks ----------

  tasks(): LocalTask[] {
    return (this.sql('SELECT data FROM tasks ORDER BY updated DESC').all() as Array<{ data: string }>).map((r) => JSON.parse(r.data) as LocalTask)
  }

  /** Own tasks with no key (number) yet — only those parsed. */
  tasksWithoutKey(): LocalTask[] {
    const rows = this.sql(`SELECT data FROM tasks WHERE json_valid(data) AND coalesce(json_extract(data, '$.key'), '') = ''`).all() as Array<{ data: string }>
    return rows.map((r) => JSON.parse(r.data) as LocalTask).filter((t) => !t.key)
  }

  putTask(t: LocalTask): void {
    this.sql('INSERT INTO tasks(id, data, updated) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated = excluded.updated').run(t.id, JSON.stringify(t), Date.now())
  }

  private tx(fn: () => void): void {
    this.db.exec('BEGIN')
    try {
      fn()
      this.db.exec('COMMIT')
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }

  /** One transaction for many days (the JSON import). */
  importDays(days: DayData[]): void {
    this.tx(() => {
      const put = this.db.prepare('INSERT OR REPLACE INTO days(day, data, updated) VALUES (?, ?, ?)')
      for (const d of days) put.run(d.day, JSON.stringify(d), Date.now())
    })
  }
}
