import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { sweepOpened } from '../../src/main/ssh/openedFiles'
import { testDir } from '../testTemp'

const DAY = 24 * 3600_000

it('files opened by Windows long ago are removed: only the app\'s own, older than a week and than the start of Windows', async () => {
  const root = testDir('ssh-opened-')
  const now = Date.now()
  const make = (name: string, days: number, fileDays = days) => {
    const dir = join(root, name)
    mkdirSync(dir)
    const file = join(dir, 'a.txt')
    writeFileSync(file, 'x')
    utimesSync(file, new Date(now - fileDays * DAY), new Date(now - fileDays * DAY))
    utimesSync(dir, new Date(now - days * DAY), new Date(now - days * DAY))
    return dir
  }
  const old = make(randomUUID(), 30)
  const fresh = make(randomUUID(), 2)
  const edited = make(randomUUID(), 30, 1)
  const strange = make('mine', 30)
  // Windows runs for 40 days: any of them may be open still
  await sweepOpened(root, now, 40 * DAY)
  expect(existsSync(old)).toBe(true)
  await sweepOpened(root, now, DAY)
  expect([old, fresh, edited, strange].map((d) => existsSync(d))).toEqual([false, true, true, true])
})
