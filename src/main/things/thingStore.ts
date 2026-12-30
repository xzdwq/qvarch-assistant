import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { GraphEdge, GraphNodeKind } from '../../shared/notebook/graph'
import { normal } from '../../shared/things/matchWords'
import { splitThingId, type GraphNode, type Thing, type ThingId } from '../../shared/things/thing'
import { isThingKind, thingKind } from '../../shared/things/things'

/** A thing as kept (its edges are asked for on their own). */
export type ThingRow = Omit<Thing, 'edges'> & { kind: string }

const ROW = 'id, kind, title, words, at'
const marks = (list: readonly unknown[]): string => list.map(() => '?').join(', ')

/**
 * The app's things in the index (data/graph.db) beside the notes: tasks, time blocks, requests, chats — and what each
 * is tied to. They come in batches (a day, a file): a batch read again replaces its things, the others are not touched.
 */
export class ThingStore {
  constructor(private db: DatabaseSync) {}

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

  // ---------- batches ----------
  /** A batch's things put anew; the same as before (its hash) — nothing written: false. */
  putBatch(kind: string, batch: string, things: readonly Thing[]): boolean {
    const hash = createHash('sha1').update(JSON.stringify(things)).digest('hex')
    const was = this.db.prepare('SELECT hash FROM batches WHERE kind = ? AND batch = ?').get(kind, batch) as { hash: string } | undefined
    if (was?.hash === hash) return false
    this.tx(() => {
      this.clear(kind, batch)
      const thing = this.db.prepare('INSERT OR REPLACE INTO things(id, kind, title, search, words, at, batch, node_kind, node_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      const untie = this.db.prepare('DELETE FROM ties WHERE id = ?')
      const tie = this.db.prepare('INSERT INTO ties(id, type, kind, name, label, line) VALUES (?, ?, ?, ?, ?, ?)')
      for (const t of things) {
        // (the same thing in another batch — this one has it now)
        untie.run(t.id)
        const node = isThingKind(kind) ? thingKind(kind).node(splitThingId(t.id).key) : undefined
        thing.run(t.id, kind, t.title, normal(`${t.title} ${t.words}`), t.words, t.at, batch, node?.kind ?? null, node?.name ?? null)
        for (const e of t.edges) tie.run(t.id, e.type, e.kind, e.name, e.label, e.line)
      }
      this.db.prepare('INSERT OR REPLACE INTO batches(kind, batch, hash) VALUES (?, ?, ?)').run(kind, batch, hash)
    })
    return true
  }
  /** The kinds it has anything of. */
  kinds(): string[] {
    return (this.db.prepare('SELECT DISTINCT kind FROM batches').all() as Array<{ kind: string }>).map((r) => r.kind)
  }
  batchesOf(kind: string): string[] {
    return (this.db.prepare('SELECT batch FROM batches WHERE kind = ? ORDER BY batch').all(kind) as Array<{ batch: string }>).map((r) => r.batch)
  }
  dropBatch(kind: string, batch: string): void {
    this.tx(() => {
      this.clear(kind, batch)
      this.db.prepare('DELETE FROM batches WHERE kind = ? AND batch = ?').run(kind, batch)
    })
  }
  private clear(kind: string, batch: string): void {
    this.db.prepare('DELETE FROM ties WHERE id IN (SELECT id FROM things WHERE kind = ? AND batch = ?)').run(kind, batch)
    this.db.prepare('DELETE FROM things WHERE kind = ? AND batch = ?').run(kind, batch)
  }

  // ---------- asking ----------
  get(ids: readonly ThingId[]): ThingRow[] {
    return ids.length ? (this.db.prepare(`SELECT ${ROW} FROM things WHERE id IN (${marks(ids)})`).all(...ids) as unknown as ThingRow[]).map((r) => ({ ...r })) : []
  }
  /** The thing a node is. */
  byNode(node: GraphNode): ThingId | undefined {
    return (this.db.prepare('SELECT id FROM things WHERE node_kind = ? AND node_name = ? LIMIT 1').get(node.kind, node.name) as { id: ThingId } | undefined)?.id
  }
  /**
   * The things with every stem in their name or words, the newest first (no stems — every one of the kinds named);
   * `named` — the ones named so before the others.
   */
  match(stems: readonly string[], kinds: readonly string[] | undefined, limit: number, named = ''): ThingRow[] {
    if ((!stems.length && !kinds) || kinds?.length === 0) return []
    const where = [...stems.map(() => 'instr(search, ?) > 0'), ...(kinds ? [`kind IN (${marks(kinds)})`] : [])]
    return this.db.prepare(`SELECT ${ROW} FROM things WHERE ${where.join(' AND ')} ORDER BY substr(search, 1, length(?)) = ? DESC, at DESC, id LIMIT ?`).all(...stems, ...(kinds ?? []), normal(named), normal(named), limit) as unknown as ThingRow[]
  }
  edgesOf(id: ThingId): GraphEdge[] {
    return (this.db.prepare('SELECT type, kind, name, label, line FROM ties WHERE id = ? ORDER BY rowid').all(id) as unknown as GraphEdge[]).map((e) => ({ ...e }))
  }
  /** Who has an edge to the node, at most `limit` (`newest` — the newest of them; else any: only the index is read). */
  holders(kind: GraphNodeKind, name: string, limit: number, newest = false): ThingId[] {
    const sql = newest
      ? 'SELECT DISTINCT t.id, h.at FROM ties t JOIN things h ON h.id = t.id WHERE t.kind = ? AND t.name = ? ORDER BY h.at DESC, t.id LIMIT ?'
      : 'SELECT DISTINCT id FROM ties WHERE kind = ? AND name = ? LIMIT ?'
    return (this.db.prepare(sql).all(kind, name, limit) as Array<{ id: ThingId }>).map((r) => r.id)
  }
}
