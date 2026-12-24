import { EventEmitter } from 'node:events'
import { rmSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DbConn } from '../../src/shared/sql'
import type { Vault } from '../../src/main/vault'
import { testDir } from '../testTemp'

/** A stand-in for a query's process: what it was given, its answer by hand. */
class FakeProc extends EventEmitter {
  sent: Array<{ conn: DbConn }> = []
  postMessage(m: { conn: DbConn }) {
    this.sent.push(m)
  }
  kill() {
    return true
  }
  answer(table: string) {
    this.emit('message', { ok: true, run: { schema: { at: Date.now(), tables: [{ name: table, columns: [] }] } } })
  }
}
const procs: FakeProc[] = []
vi.mock('electron', () => ({
  safeStorage: { isEncryptionAvailable: () => false },
  utilityProcess: {
    fork: () => {
      const p = new FakeProc()
      procs.push(p)
      return p
    },
  },
}))
const { SqlStore } = await import('../../src/main/sql/store')

const names = (r: unknown) => (r as { tables: Array<{ name: string }> }).tables.map((t) => t.name)

describe('the structure of a connection, read for completion', () => {
  let dir: string
  beforeEach(() => {
    dir = testDir('sqlstore-')
    procs.length = 0
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const store = () => {
    const s = new SqlStore(dir, 'w.js', {} as Vault)
    const [c] = s.save({ id: '', name: 'main', kind: 'sqlite', file: 'one.sqlite' } as DbConn)
    return { s, c }
  }
  it('asked by several blocks at once — read once, given to all, kept', async () => {
    const { s } = store()
    const asked = [s.schema('main'), s.schema('main'), s.schema('main'), s.schema('main')]
    expect(procs).toHaveLength(1)
    procs[0].answer('items')
    for (const r of await Promise.all(asked)) expect(names(r)).toEqual(['items'])
    expect(names(await s.schema('main'))).toEqual(['items'])
    expect(procs).toHaveLength(1)
  })
  it('the connection saved to another database: read anew — what the old settings still read is not shown for it', async () => {
    const { s, c } = store()
    const old = s.schema('main')
    s.save({ ...c, file: 'two.sqlite' })
    const now = s.schema('main')
    expect(procs).toHaveLength(2)
    procs[1].answer('new_table')
    procs[0].answer('old_table')
    expect(names(await now)).toEqual(['new_table'])
    await old
    expect(names(await s.schema('main'))).toEqual(['new_table'])
  })
  it('failed — said, and read again when asked again', async () => {
    const { s } = store()
    const r = s.schema('main')
    procs[0].emit('message', { ok: false, error: 'нет сети' })
    expect(await r).toEqual({ error: 'нет сети' })
    const again = s.schema('main')
    procs[1].answer('items')
    expect(names(await again)).toEqual(['items'])
  })
})
