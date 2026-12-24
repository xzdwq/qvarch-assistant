import { describe, expect, it, vi } from 'vitest'

/** A stand-in for a MySQL connection: it opens when told; what was sent by it. */
let open: (() => void) | undefined
const conn = {
  threadId: 1,
  on: vi.fn(),
  connect: vi.fn((cb: () => void) => void (open = cb)),
  destroy: vi.fn(),
  end: vi.fn((cb?: () => void) => cb?.()),
  query: vi.fn((_o: unknown, cb: (e: null, rows: unknown[], fields: unknown[]) => void) => cb(null, [], [])),
}
vi.mock('mysql2', () => ({ default: { createConnection: () => conn } }))
const { runSql } = await import('../../src/main/sql/engine')

describe('MySQL: stopped while connecting', () => {
  it('the connection is closed once open, nothing is sent', async () => {
    const ac = new AbortController()
    const run = runSql({ id: 't', name: 't', kind: 'mysql', host: '127.0.0.1', database: 'd', user: 'u' }, 'select 1', [], 'run', ac.signal).then(
      () => 'ran',
      (e: Error) => e.message,
    )
    await vi.waitFor(() => expect(open).toBeDefined())
    ac.abort()
    open!()
    expect(await run).toContain('Запрос остановлен')
    expect(conn.destroy).toHaveBeenCalled()
    expect(conn.query).not.toHaveBeenCalled()
  })
})
