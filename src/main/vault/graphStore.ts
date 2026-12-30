import type { DatabaseSync } from 'node:sqlite'
import { GRAPH_NODE_KINDS, NODE_KIND, type GraphEdge, type GraphNodeKind } from '../../shared/notebook/graph'
import type { KbChunk } from '../../shared/notebook/kbChunks'
import { yoWords } from '../../shared/notebook/kbQuery'
import { ThingStore } from '../things/thingStore'
import { openGraphDb } from './graphDb'

/** A note's name as its pieces' title (its file name without the extension). */
const noteTitle = (path: string) => (path.split('/').pop() ?? path).replace(/\.[^.]+$/, '')

/** The kinds of things that say nothing of two notes sharing them (a kind of block: half the notebook has it). */
const WEIGHTLESS = GRAPH_NODE_KINDS.filter((k) => !NODE_KIND[k].weight)
/** The tables a note's rows are in (each keyed by `path`). */
const NOTE_TABLES = ['docs', 'edges', 'kb'] as const

/** A piece found, with its note and how well it matched (lower — better: FTS5's bm25). */
export interface KbHit extends KbChunk {
  path: string
  title: string
  score: number
}

/** An edge of some note, as stored. */
export interface StoredEdge extends GraphEdge {
  path: string
}

/**
 * The notebook's graph on disk (SQLite, data/graph.db): a row per note (its text's hash, its file's stamp, the shared
 * document it is) and its edges. Derived from the notes — a broken or older file is thrown away and made again.
 */
export class GraphStore {
  private db: DatabaseSync

  /** The app's other things, in the same file. */
  readonly things: ThingStore

  constructor(file: string) {
    this.db = openGraphDb(file)
    this.things = new ThingStore(this.db)
  }
  close(): void {
    this.db.close()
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

  // ---------- a note's row ----------
  docOf(path: string): { hash: string; stamp: string } | undefined {
    return this.db.prepare('SELECT hash, stamp FROM docs WHERE path = ?').get(path) as { hash: string; stamp: string } | undefined
  }
  /** A note's edges and its knowledge-base pieces put anew. */
  put(path: string, hash: string, stamp: string, shared: string | undefined, edges: readonly GraphEdge[], chunks: readonly KbChunk[] = []): void {
    this.tx(() => {
      // (a new note has no pieces yet: looking for them reads the whole of them — a notebook read anew was slow by it)
      if (this.docOf(path)) this.db.prepare('DELETE FROM kb WHERE path = ?').run(path)
      this.db.prepare('INSERT INTO docs(path, hash, stamp, shared) VALUES (?, ?, ?, ?) ON CONFLICT(path) DO UPDATE SET hash = excluded.hash, stamp = excluded.stamp, shared = excluded.shared').run(path, hash, stamp, shared ?? null)
      this.db.prepare('DELETE FROM edges WHERE path = ?').run(path)
      const ins = this.db.prepare('INSERT INTO edges(path, type, kind, name, label, line) VALUES (?, ?, ?, ?, ?, ?)')
      for (const e of edges) ins.run(path, e.type, e.kind, e.name, e.label, e.line)
      const kb = this.db.prepare('INSERT INTO kb(path, title, heading, block, line_from, line_to, text, yo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      const title = noteTitle(path)
      for (const c of chunks) kb.run(path, title, c.heading, c.block ? JSON.stringify(c.block) : null, c.lineFrom, c.lineTo, c.text, yoWords(`${c.heading} ${c.text}`))
    })
  }
  /** The pieces matching an FTS5 query (kbMatch), best first: a title's word counts most, then a heading's; `paths` — of these notes only. */
  kbSearch(match: string, limit: number, paths?: readonly string[]): KbHit[] {
    const rows = this.db
      .prepare(`SELECT path, title, heading, block, line_from, line_to, text, bm25(kb, 0, 5, 3, 0, 0, 0, 1, 1) AS score FROM kb WHERE kb MATCH ? ${paths ? 'AND path IN (SELECT value FROM json_each(?))' : ''} ORDER BY score LIMIT ?`)
      .all(match, ...(paths ? [JSON.stringify(paths)] : []), limit) as Array<{ path: string; title: string; heading: string; block: string | null; line_from: number; line_to: number; text: string; score: number }>
    return rows.map((r) => ({ path: r.path, title: r.title, heading: r.heading, ...(r.block ? { block: JSON.parse(r.block) as KbChunk['block'] } : {}), lineFrom: Number(r.line_from), lineTo: Number(r.line_to), text: r.text, score: r.score }))
  }
  /** The file touched, its text the same: its stamp only. */
  restamp(path: string, stamp: string): void {
    this.db.prepare('UPDATE docs SET stamp = ? WHERE path = ?').run(stamp, path)
  }
  /** A note (a folder — all under it) gone. */
  remove(path: string): void {
    this.tx(() => {
      for (const t of NOTE_TABLES) this.db.prepare(`DELETE FROM ${t} WHERE path = ? OR substr(path, 1, length(?) + 1) = ? || '/'`).run(path, path, path)
    })
  }
  /** A note (a folder — all under it) renamed: its rows follow, nothing read again. */
  rename(from: string, to: string): void {
    this.tx(() => {
      for (const t of NOTE_TABLES) this.db.prepare(`UPDATE ${t} SET path = ? || substr(path, length(?) + 1) WHERE path = ? OR substr(path, 1, length(?) + 1) = ? || '/'`).run(to, from, from, from, from)
      // (a piece's title is its note's name)
      for (const r of this.db.prepare(`SELECT DISTINCT path FROM kb WHERE path = ? OR substr(path, 1, length(?) + 1) = ? || '/'`).all(to, to, to) as Array<{ path: string }>) this.db.prepare('UPDATE kb SET title = ? WHERE path = ?').run(noteTitle(r.path), r.path)
    })
  }
  /** Every indexed note. */
  paths(): string[] {
    return (this.db.prepare('SELECT path FROM docs').all() as Array<{ path: string }>).map((r) => r.path)
  }

  // ---------- reading the graph ----------
  edgesOf(path: string): GraphEdge[] {
    return this.db.prepare('SELECT type, kind, name, label, line FROM edges WHERE path = ? ORDER BY line').all(path) as unknown as GraphEdge[]
  }
  /** The other notes having what this one has (a tag, a table…), with how many notes have each. */
  sharing(path: string): Array<StoredEdge & { df: number }> {
    return this.db
      .prepare(
        `SELECT o.path, o.type, o.kind, o.name, o.label, o.line,
           (SELECT count(DISTINCT d.path) FROM edges d WHERE d.kind = o.kind AND d.name = o.name) AS df
         FROM edges o
         WHERE o.path != ? AND o.kind NOT IN (${WEIGHTLESS.map(() => '?').join(', ')}) AND EXISTS (SELECT 1 FROM edges s WHERE s.path = ? AND s.kind = o.kind AND s.name = o.name)`,
      )
      .all(path, ...WEIGHTLESS, path) as unknown as Array<StoredEdge & { df: number }>
  }
  /** Every edge to a thing of this kind (links to notes — to resolve them). */
  edgesOfKind(kind: GraphNodeKind): StoredEdge[] {
    return this.db.prepare('SELECT path, type, kind, name, label, line FROM edges WHERE kind = ?').all(kind) as unknown as StoredEdge[]
  }
  /** The notes with an edge to this thing, at most `limit`. */
  having(kind: GraphNodeKind, name: string, limit: number): string[] {
    return (this.db.prepare('SELECT DISTINCT path FROM edges WHERE kind = ? AND name = ? LIMIT ?').all(kind, name, limit) as Array<{ path: string }>).map((r) => r.path)
  }
  /** The note a shared document is. */
  pathOfShared(doc: string): string | undefined {
    return (this.db.prepare('SELECT path FROM docs WHERE shared = ?').get(doc) as { path: string } | undefined)?.path
  }
  sharedOf(path: string): string | undefined {
    return (this.db.prepare('SELECT shared FROM docs WHERE path = ?').get(path) as { shared: string | null } | undefined)?.shared ?? undefined
  }
  /** The edges to things whose name or label has `q` (of these kinds); a tag — `#q`: it and the ones nested in it. */
  find(q: string, kinds: readonly GraphNodeKind[], limit = 400): StoredEdge[] {
    const marks = kinds.map(() => '?').join(', ')
    return this.db
      .prepare(`SELECT path, type, kind, name, label, line FROM edges WHERE kind IN (${marks}) AND (instr(name, ?) > 0 OR instr(lower(label), ?) > 0) LIMIT ?`)
      .all(...kinds, q, q, limit) as unknown as StoredEdge[]
  }
  /** The notes tagged so, or with a tag nested in it (`#a` — `#a/b` too). */
  tagged(tag: string, limit = 400): StoredEdge[] {
    return this.db
      .prepare(`SELECT path, type, kind, name, label, line FROM edges WHERE kind = 'tag' AND (name = ? OR substr(name, 1, length(?) + 1) = ? || '/') LIMIT ?`)
      .all(tag, tag, tag, limit) as unknown as StoredEdge[]
  }
  /** Every edge of the notebook to things of these kinds (the whole graph's view). */
  edgesOfKinds(kinds: readonly GraphNodeKind[]): StoredEdge[] {
    return this.db.prepare(`SELECT path, type, kind, name, label, line FROM edges WHERE kind IN (${kinds.map(() => '?').join(', ')})`).all(...kinds) as unknown as StoredEdge[]
  }
  /** Every tag with how many notes have it. */
  tags(): Array<{ name: string; label: string; count: number }> {
    return this.db.prepare(`SELECT name, min(label) AS label, count(DISTINCT path) AS count FROM edges WHERE kind = 'tag' GROUP BY name ORDER BY count DESC, name`).all() as unknown as Array<{ name: string; label: string; count: number }>
  }
}
