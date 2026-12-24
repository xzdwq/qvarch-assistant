import { randomUUID } from 'node:crypto'
import { readdir, rm, stat } from 'node:fs/promises'
import { tmpdir, uptime } from 'node:os'
import { join } from 'node:path'

/** Where «Открыть» brings a server's file (one folder of the app's own in %TEMP%; each file in a folder of its own). */
const OPEN_DIR = join(tmpdir(), 'qvarch-ssh')
/** A folder made by newOpenDir. */
const OWN_NAME = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const KEEP_MS = 7 * 24 * 3600_000

/** A new folder's path for a file to open. */
export const newOpenDir = () => join(OPEN_DIR, randomUUID())

/** The newest change of a folder and the files in it. */
async function lastChange(dir: string): Promise<number> {
  const names = await readdir(dir)
  const times = await Promise.all([dir, ...names.map((n) => join(dir, n))].map(async (p) => (await stat(p)).mtimeMs))
  return Math.max(...times)
}

/**
 * The files opened long ago removed: older than a week and than this start of Windows — a program that had one open
 * does not run any more. One that cannot be removed waits for the next time.
 */
export async function sweepOpened(root = OPEN_DIR, now = Date.now(), upMs = uptime() * 1000): Promise<void> {
  const before = Math.min(now - KEEP_MS, now - upMs)
  for (const name of await readdir(root).catch(() => [] as string[])) {
    if (!OWN_NAME.test(name)) continue
    const dir = join(root, name)
    try {
      if ((await lastChange(dir)) < before) await rm(dir, { recursive: true, force: true })
    } catch {
      // held or gone
    }
  }
}
