import { afterEach, expect, it } from 'vitest'
import { TestPg } from '../testPg'

/** The tests' own PostgreSQL never outlives them: stopped while it starts, and when its process is gone already. */
let pg: TestPg
afterEach(() => pg?.stop(), 90_000)

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

it('stopped halfway through the start (its hook ran out of time): the start fails, no process stays, no new attempt', async () => {
  pg = new TestPg()
  const started = pg.start().then(() => 'запущен', () => 'остановлен')
  while (!pg.process) await new Promise((r) => setTimeout(r, 5))
  const pid = pg.process.pid!
  await pg.stop()
  expect(await started).toBe('остановлен')
  expect(alive(pid)).toBe(false)
  expect(pg.process).toBeUndefined()
}, 120_000)

it('stopped before its folder is ready: no server is started at all', async () => {
  pg = new TestPg()
  const started = pg.start().then(() => 'запущен', () => 'остановлен')
  await pg.stop()
  expect(await started).toBe('остановлен')
  expect(pg.process).toBeUndefined()
}, 120_000)

it('stopped twice, the process gone already: does not wait for it again', async () => {
  pg = new TestPg()
  await pg.start()
  const server = pg.process!
  await pg.stop()
  expect(server.exitCode).toBe(0)
  const t = Date.now()
  await pg.stop()
  expect(Date.now() - t).toBeLessThan(5000)
}, 120_000)
