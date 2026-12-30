import { rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/**
 * The index's version — its layout and how the notes are read (raised when either changes: 2 — a number is a tag;
 * 6 — what a note hides is not read; 7 — a long line is read to its end); another one — the index is made anew (it is derived: the notes are the truth).
 */
const SCHEMA = 7

/** The tables of the index, each with what it is made by. */
const TABLES: Record<string, string> = {
  docs: 'CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, hash TEXT NOT NULL, stamp TEXT NOT NULL, shared TEXT);',
  edges: `CREATE TABLE IF NOT EXISTS edges (path TEXT NOT NULL, type TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, label TEXT NOT NULL, line INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS edges_path ON edges(path);
    CREATE INDEX IF NOT EXISTS edges_node ON edges(kind, name, path);`,
  kb: `CREATE VIRTUAL TABLE IF NOT EXISTS kb USING fts5(path UNINDEXED, title, heading, block UNINDEXED, line_from UNINDEXED, line_to UNINDEXED, text, yo, tokenize='unicode61 remove_diacritics 2');`,
  // the app's other things (ThingStore)
  things: `CREATE TABLE IF NOT EXISTS things (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, search TEXT NOT NULL, words TEXT NOT NULL, at INTEGER NOT NULL, batch TEXT NOT NULL, node_kind TEXT, node_name TEXT);
    CREATE INDEX IF NOT EXISTS things_batch ON things(kind, batch);
    CREATE INDEX IF NOT EXISTS things_node ON things(node_kind, node_name);`,
  ties: `CREATE TABLE IF NOT EXISTS ties (id TEXT NOT NULL, type TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, label TEXT NOT NULL, line INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ties_id ON ties(id);
    CREATE INDEX IF NOT EXISTS ties_node ON ties(kind, name, id);`,
  batches: 'CREATE TABLE IF NOT EXISTS batches (kind TEXT NOT NULL, batch TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (kind, batch));',
}

/** The index opened (data/graph.db); one of another version, a broken one — made anew. */
export function openGraphDb(file: string): DatabaseSync {
  try {
    return opened(file)
  } catch {
    // broken — anew (everything is read again)
    for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true })
    return opened(file)
  }
}

function opened(file: string): DatabaseSync {
  const db = new DatabaseSync(file)
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
    const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
    if (version !== SCHEMA) {
      db.exec(Object.keys(TABLES).map((t) => `DROP TABLE IF EXISTS ${t};`).join(' '))
      // (the rows dropped leave the file too: an older index may have kept what notes hide)
      db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);')
    }
    db.exec(`${Object.values(TABLES).join('\n')} PRAGMA user_version = ${SCHEMA};`)
    return db
  } catch (e) {
    // (left open, the file could not be removed)
    db.close()
    throw e
  }
}
