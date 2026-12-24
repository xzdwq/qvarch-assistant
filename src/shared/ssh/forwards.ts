/**
 * A session's port forwards: `local` — a port of this PC that leads to an address seen from the server; `remote` — a
 * port of the server that leads to an address seen from this PC.
 */
export const FORWARD_DIRS = ['local', 'remote'] as const
export type ForwardDir = (typeof FORWARD_DIRS)[number]
export const FORWARD_DIR_INFO: Record<ForwardDir, { label: string; hint: string }> = {
  local: { label: 'Локальный', hint: 'Порт на этом компьютере → адрес, видимый с сервера' },
  remote: { label: 'Удалённый', hint: 'Порт на сервере → адрес, видимый с этого компьютера' },
}

export interface PortForward {
  id: string
  dir: ForwardDir
  /** The address listened on (this PC's or the server's): only itself unless the person typed another one. */
  bind: string
  port: number
  toHost: string
  toPort: number
  /** Switched on with the session's connection. */
  auto: boolean
}
export const LOOPBACK = '127.0.0.1'

/** (`failed` — not opened, or stopped by a lost connection: its `error` says why.) */
export const FORWARD_STATES = ['starting', 'on', 'failed'] as const
export type ForwardState = (typeof FORWARD_STATES)[number]
export const FORWARD_STATE_LABEL: Record<ForwardState, string> = { starting: 'включается', on: 'включён', failed: 'не работает' }
/** A forward that is on, or was until something went wrong (one that is off has no status). */
export interface ForwardStatus {
  sessionId: string
  id: string
  state: ForwardState
  /** Why it failed; on one that is on — why its last connection did not get through. */
  error?: string
}

const isPort = (n: number) => Number.isInteger(n) && n >= 1 && n <= 65535
const address = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 255) : '')
const samePlace = (a: PortForward, b: PortForward) => a.dir === b.dir && a.port === b.port && a.bind.toLowerCase() === b.bind.toLowerCase()

/** Forwards as sent (anything) → valid ones, or why one is not; an address not given is the loopback. */
export function cleanForwards(v: unknown): { ok: true; forwards: PortForward[] } | { ok: false; error: string } {
  const forwards: PortForward[] = []
  for (const x of Array.isArray(v) ? v : []) {
    const f = (x ?? {}) as Record<string, unknown>
    const dir = FORWARD_DIRS.find((d) => d === f.dir) ?? 'local'
    const next: PortForward = { id: address(f.id) || `f${forwards.length + 1}`, dir, bind: address(f.bind) || LOOPBACK, port: Number(f.port), toHost: address(f.toHost) || LOOPBACK, toPort: Number(f.toPort), auto: f.auto === true }
    if (!isPort(next.port) || !isPort(next.toPort)) return { ok: false, error: 'Проброс: порт — число от 1 до 65535' }
    if (/\s/.test(next.bind + next.toHost)) return { ok: false, error: 'Проброс: в адресе не должно быть пробелов' }
    if (forwards.some((o) => samePlace(o, next))) return { ok: false, error: `Проброс: ${next.bind}:${next.port} указан дважды` }
    forwards.push(next)
  }
  return { ok: true, forwards }
}
/** The same forward, whether or not it is switched on with the connection. */
export const sameForward = (a: PortForward, b: PortForward) => samePlace(a, b) && a.toHost === b.toHost && a.toPort === b.toPort

/** `8080 → db:5432`: the address listened on is told only when it is not the loopback. */
export function forwardText(f: PortForward): string {
  return `${f.bind === LOOPBACK ? '' : `${f.bind}:`}${f.port} → ${f.toHost}:${f.toPort}`
}
