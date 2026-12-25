import { memoryShort } from './tabStats'

/** A page's memory before and after it was asked to free it (KB). */
export interface FreedMemory {
  before: number
  after: number
}
/** Still this much after a cleaning — the page itself needs it: only a new process gives it back. */
export const HEAVY_PAGE_KB = 500 * 1024
/** Less than this freed — nothing to speak of. */
const NOTHING_KB = 1024

export const stillHeavy = (f: FreedMemory): boolean => f.after >= HEAVY_PAGE_KB
/** What was freed, in words: «−1,2 ГБ», «уже чисто». */
export function freedText(f: FreedMemory): string {
  const freed = f.before - f.after
  return freed < NOTHING_KB ? 'лишнего нет' : `−${memoryShort(freed)}`
}

/**
 * The memory once it stops falling (a process gives it back in parts): asked again and again, until two answers are
 * the same or `tries` run out.
 */
export async function settledMemory(read: () => number | undefined, pause: () => Promise<void>, tries = 10): Promise<number | undefined> {
  let last = read()
  for (let i = 0; i < tries; i++) {
    await pause()
    const now = read()
    if (now === undefined || last === undefined) return now ?? last
    if (last - now < NOTHING_KB) return Math.min(last, now)
    last = now
  }
  return last
}
