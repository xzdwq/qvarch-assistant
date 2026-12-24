import * as Y from 'yjs'
import type { Db, Sql } from '../../db'

/**
 * A shared document's history: Yjs updates appended as they come; every so many — merged into one state (the
 * updates it holds dropped). A document is the state plus the updates after it.
 */
export const DOC_MIGRATIONS = [
  `create table doc_updates (
     seq bigserial primary key,
     doc uuid not null references space_docs (id) on delete cascade,
     update bytea not null,
     author text not null references qa_devices (id),
     at timestamptz not null default now()
   );
   create index doc_updates_doc on doc_updates (doc, seq);
   create table doc_state (
     doc uuid primary key references space_docs (id) on delete cascade,
     state bytea not null,
     upto bigint not null
   );`,
]

/** Updates after the state before they are merged into it. */
export const COMPACT_EVERY = 200

/** Text of a document's state (for tests and checks). */
export const docText = (y: Y.Doc): string => y.getText('text').toString()

export class DocStore {
  constructor(private readonly db: Db) {}

  /** An update kept (in a transaction of the caller's, or on its own). */
  async append(doc: string, update: Uint8Array, author: string, sql: Sql = this.db): Promise<number> {
    const r = await sql.one<{ seq: number }>('insert into doc_updates (doc, update, author) values ($1, $2, $3) returning seq', [doc, Buffer.from(update), author])
    return r!.seq
  }
  /** The document as kept: its state, the updates after it applied. */
  async load(doc: string): Promise<{ y: Y.Doc; pending: number }> {
    const { y, seqs } = await this.read(doc, this.db)
    return { y, pending: seqs.length }
  }
  /**
   * The state and the updates not merged into it yet, read by one statement: a merge going on is seen whole or not at
   * all. Every update there counts, whatever its number (one given its number earlier may be committed later).
   */
  private async read(doc: string, sql: Sql): Promise<{ y: Y.Doc; seqs: number[] }> {
    const rows = await sql.rows<{ seq: number | null; data: Buffer }>(
      `select null::bigint as seq, state as data from doc_state where doc = $1
       union all select seq, update from doc_updates where doc = $1 order by seq nulls first`,
      [doc],
    )
    const y = new Y.Doc()
    for (const r of rows) Y.applyUpdate(y, r.data)
    return { y, seqs: rows.flatMap((r) => (r.seq === null ? [] : [r.seq])) }
  }
  /** The updates merged into the state: exactly the ones read here go (one merge of a document at a time). */
  async compact(doc: string): Promise<void> {
    await this.db.tx(async (sql) => {
      await sql.rows(`select pg_advisory_xact_lock(hashtext('doc'), hashtext($1))`, [doc])
      const { y, seqs } = await this.read(doc, sql)
      if (!seqs.length) return
      await sql.rows('insert into doc_state (doc, state, upto) values ($1, $2, $3) on conflict (doc) do update set state = excluded.state, upto = excluded.upto', [doc, Buffer.from(Y.encodeStateAsUpdate(y)), seqs[seqs.length - 1]])
      await sql.rows('delete from doc_updates where doc = $1 and seq = any($2::bigint[])', [doc, seqs])
    })
  }
}
