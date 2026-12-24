/**
 * File transfers between the PC and an SSH server: a queue — a few at a time, each with its progress; a failed or
 * cancelled one does not stop the others. The state here is plain; main moves the bytes.
 */

export const TRANSFER_DIRS = ['up', 'down'] as const
export type TransferDir = (typeof TRANSFER_DIRS)[number]
/** (`skipped` — left out on purpose, its `error` says why: links inside a folder.) */
export const TRANSFER_STATES = ['queued', 'running', 'done', 'failed', 'cancelled', 'skipped'] as const
export type TransferState = (typeof TRANSFER_STATES)[number]
/** How many files go at once. */
export const TRANSFER_PARALLEL = 3

export interface Transfer {
  id: string
  sessionId: string
  dir: TransferDir
  /** Where from and where to (a local path, a remote one — by `dir`). */
  from: string
  to: string
  /** The file's name (shown). */
  name: string
  size: number
  done: number
  state: TransferState
  error?: string
  startedAt?: number
  endedAt?: number
}

const ENDED: ReadonlySet<TransferState> = new Set(['done', 'failed', 'cancelled', 'skipped'])
export const transferEnded = (t: Pick<Transfer, 'state'>) => ENDED.has(t.state)

/** The place a transfer writes to: a server's path as it is, a Windows' one whatever its letters' case. */
const targetOf = (t: Transfer) => (t.dir === 'up' ? `up ${t.sessionId} ${t.to}` : `down ${t.to.toLowerCase()}`)

/**
 * The queued ones to start now: as many as there are free places, oldest first; one that writes where another is
 * writing waits for it.
 */
export function transfersToStart(list: readonly Transfer[], parallel = TRANSFER_PARALLEL): Transfer[] {
  const running = list.filter((t) => t.state === 'running')
  const taken = new Set(running.map(targetOf))
  const start: Transfer[] = []
  for (const t of list) {
    if (running.length + start.length >= parallel) break
    if (t.state !== 'queued' || taken.has(targetOf(t))) continue
    taken.add(targetOf(t))
    start.push(t)
  }
  return start
}

/** A transfer's speed, bytes a second (none while it has not started or moved nothing). */
export function transferSpeed(t: Pick<Transfer, 'done' | 'startedAt' | 'endedAt'>, now = Date.now()): number {
  if (!t.startedAt || !t.done) return 0
  const s = ((t.endedAt ?? now) - t.startedAt) / 1000
  return s > 0 ? t.done / s : 0
}

/** The ended ones beyond the newest `keep` are forgotten (the list does not grow without end). */
export function trimEnded(list: readonly Transfer[], keep = 200): Transfer[] {
  const ended = list.filter(transferEnded)
  if (ended.length <= keep) return [...list]
  const drop = new Set(ended.slice(0, ended.length - keep).map((t) => t.id))
  return list.filter((t) => !drop.has(t.id))
}

/** How often the list goes to the window (ms): a long one — less often (it goes whole). */
export const tellEvery = (length: number) => Math.min(2000, Math.max(200, length / 5))

/** The temporary name a file is written under until it arrives whole: the transfer's own — never another's file. */
export const partName = (path: string, transferId: string) => `${path}.${transferId.slice(0, 8)}.part`

/** Links found inside a folder, as the list says them (a few by name). */
export function skippedLinksText(names: readonly string[]): string {
  const shown = names.slice(0, 3).join(', ')
  return `Ссылки внутри папки не переданы (${names.length}): ${shown}${names.length > 3 ? '…' : ''}`
}
