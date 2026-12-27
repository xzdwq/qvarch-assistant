/**
 * How a Linux server is doing, for the line over its terminal: a small `sh` loop on the server prints /proc's numbers
 * every couple of seconds (disks — rarely); here its command and the reader that turns what it prints into figures.
 */

export interface ServerDisk {
  mount: string
  /** Bytes. */
  total: number
  used: number
  free: number
  /** As `df` counts it (the part kept for root is not free). */
  percent: number
}
export interface ServerStats {
  host: string
  user: string
  /** Busy share of all cores, % (needs two readings: the first has none). */
  cpu?: number
  /** Bytes. */
  memory?: { used: number; total: number }
  /** Bytes a second (needs two readings too). */
  net?: { up: number; down: number }
  /** Seconds since the server started. */
  uptime?: number
  disks: ServerDisk[]
}

/** How loaded something is (a share taken, %): from the heaviest, each — from its percent on. */
const LOAD_LEVELS = [
  { level: 'full', from: 90 },
  { level: 'high', from: 75 },
  { level: 'mid', from: 50 },
  { level: 'low', from: 0 },
] as const
export type LoadLevel = (typeof LOAD_LEVELS)[number]['level']
/** (by the rounded percent: the colour changes with the number shown) */
export const loadLevel = (percent: number): LoadLevel => LOAD_LEVELS.find((l) => Math.round(percent) >= l.from)?.level ?? 'low'

/** Every part of a script's output starts with this and the part's name. */
const PART = '#qa-'
export const partMark = (name: string) => `echo "${PART}${name}"`
/** A script's output → its parts by name, as lines (what came before the first one — a greeting — is dropped). */
export function outputParts(out: string): Record<string, string[]> {
  const parts: Record<string, string[]> = {}
  let at: string[] | undefined
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith(PART)) at = parts[line.slice(PART.length).trim()] = []
    else if (line.trim()) at?.push(line)
  }
  return parts
}

/**
 * A script run by `sh` whatever the login shell is (bash, fish, csh…): in single quotes, so it must have no `'`, `\`
 * or `!` in it.
 */
export const shCommand = (script: string) => `exec sh -c '${script}'`

/**
 * `df` made safe: only local disks where it can (a dead network one would hang it), at most 5 s where `timeout` is.
 * Used as `$t $d`.
 */
export const DF_SETUP = 't="timeout 5"; $t true 2>/dev/null || t=; d="df -kPl"; $t $d / >/dev/null 2>&1 || d="df -kP"'
/** The disks: the read-only mounts, then `df`. */
export const DISK_PARTS = `${partMark('ro')}; grep -E "^[^ ]+ [^ ]+ [^ ]+ ro[, ]" /proc/mounts; ${partMark('disk')}; $t $d 2>/dev/null`

const EVERY_S = 2
/** The slow part (names, interfaces, disks) — once in so many readings. */
const SLOW_EVERY = 15
/** The loop: ends by itself when nobody listens any more (its first `echo` fails). Not Linux — exits at once. */
export const STATS_COMMAND = shCommand(
  [
    `[ -r /proc/stat ] || exit 3; export LC_ALL=C; ${DF_SETUP}; n=0; while :; do ${partMark('cpu')} || exit; grep "^cpu " /proc/stat`,
    `${partMark('mem')}; grep -E "^(Mem|Swap|Buffers|Cached)" /proc/meminfo`,
    `${partMark('net')}; cat /proc/net/dev 2>/dev/null`,
    `${partMark('uptime')}; cat /proc/uptime`,
    `if [ $((n % ${SLOW_EVERY})) -eq 0 ]; then ${partMark('host')}; cat /proc/sys/kernel/hostname; ${partMark('user')}; id -un`,
    `${partMark('links')}; for i in /sys/class/net/*; do [ -e "$i/device" ] && echo "\${i##*/}"; done`,
    `${DISK_PARTS}; fi`,
    // (the second reading sooner: the figures that need two are there at once)
    `${partMark('end')}; n=$((n+1)); if [ $n -eq 1 ]; then sleep 1; else sleep ${EVERY_S}; fi; done`,
  ].join('; '),
)

/** /proc/meminfo's lines → bytes by name. */
export function parseMeminfo(lines: readonly string[] = []): Record<string, number> {
  const r: Record<string, number> = {}
  for (const l of lines) {
    const m = l.match(/^([\w()]+):\s+(\d+)/)
    if (m) r[m[1]] = Number(m[2]) * 1024
  }
  return r
}
/** What is taken for good: caches count as free (an old kernel does not tell `MemAvailable` — worked out). */
export function memoryUse(m: Record<string, number>): { used: number; total: number; available: number } | undefined {
  if (!m.MemTotal) return undefined
  const available = m.MemAvailable ?? (m.MemFree ?? 0) + (m.Buffers ?? 0) + (m.Cached ?? 0)
  return { total: m.MemTotal, available, used: Math.max(0, m.MemTotal - available) }
}

/** An interface's bytes since the server started. */
export interface LinkBytes {
  name: string
  down: number
  up: number
}
export function parseNetDev(lines: readonly string[] = []): LinkBytes[] {
  return lines.flatMap((l) => {
    const m = l.match(/^\s*([^\s|]+):\s*(\d.*)$/)
    const n = m?.[2].trim().split(/\s+/).map(Number)
    return m && n && n.length >= 9 ? [{ name: m[1], down: n[0], up: n[8] }] : []
  })
}

/** One `df -P` line: its source, three numbers, a percent, the mount (it may have spaces). */
export function parseDfLine(line: string) {
  const m = line.match(/^(.+?)\s+(\d+)\s+(\d+)\s+(-?\d+)\s+(\d+)%\s+(\/.*)$/)
  return m ? { source: m[1], total: Number(m[2]), used: Number(m[3]), free: Math.max(0, Number(m[4])), percent: Number(m[5]), mount: m[6] } : undefined
}
/**
 * `df`'s lines → the disks: real devices (a path as the source), each once, by its shortest mount. Read-only ones never
 * fill up (packed images are always 100 %) — left out, except the root. The root first, then the fullest.
 */
export function parseDisks(df: readonly string[] = [], readOnly: readonly string[] = []): ServerDisk[] {
  const ro = new Set(readOnly.map((l) => (l.split(' ')[1] ?? '').replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8)))))
  const bySource = new Map<string, ServerDisk>()
  for (const line of df) {
    const d = parseDfLine(line)
    if (!d?.total) continue
    const root = d.mount === '/'
    if (!root && (!d.source.includes('/') || ro.has(d.mount))) continue
    const had = bySource.get(d.source)
    if (had && had.mount.length <= d.mount.length) continue
    bySource.set(d.source, { mount: d.mount, total: d.total * 1024, used: d.used * 1024, free: d.free * 1024, percent: d.percent })
  }
  return [...bySource.values()].sort((a, b) => Number(b.mount === '/') - Number(a.mount === '/') || b.percent - a.percent || a.mount.localeCompare(b.mount))
}

/** What two readings are compared by. */
interface Counters {
  at: number
  busy: number
  all: number
  down: number
  up: number
}
/** More than this without a whole reading — not our script's output. */
const MAX_HELD = 512 * 1024

/** The loop's output, as it comes (cut anywhere) → the figures after each whole reading. */
export class StatsReader {
  private held = ''
  private last?: Counters
  /** The interfaces with real hardware behind them (none — a container: all but the loopback). */
  private links = new Set<string>()
  private slow: Pick<ServerStats, 'host' | 'user' | 'disks'> = { host: '', user: '', disks: [] }

  /** The latest figures, when the chunk ended a reading. */
  feed(chunk: string): ServerStats | undefined {
    this.held += chunk
    let latest: ServerStats | undefined
    for (let m = END.exec(this.held); m; m = END.exec(this.held)) {
      const text = this.held.slice(0, m.index)
      this.held = this.held.slice(m.index + m[0].length)
      latest = this.reading(outputParts(text)) ?? latest
    }
    if (this.held.length > MAX_HELD) this.held = ''
    return latest
  }

  private reading(p: Record<string, string[]>): ServerStats | undefined {
    // user nice system idle iowait irq softirq steal (guest time is in user's already)
    const cpu = p.cpu?.[0]?.trim().split(/\s+/).slice(1, 9).map(Number)
    if (!cpu || cpu.length < 4) return undefined
    if (p.links) this.links = new Set(p.links.map((l) => l.trim()))
    if (p.host) this.slow = { host: p.host[0]?.trim() ?? '', user: p.user?.[0]?.trim() ?? '', disks: parseDisks(p.disk, p.ro) }
    const all = cpu.reduce((a, b) => a + b, 0)
    const net = parseNetDev(p.net).filter((l) => (this.links.size ? this.links.has(l.name) : l.name !== 'lo'))
    const uptime = Number(p.uptime?.[0]?.split(' ')[0])
    const now: Counters = { at: uptime, all, busy: all - cpu[3] - (cpu[4] ?? 0), down: sum(net, 'down'), up: sum(net, 'up') }
    const was = this.last
    this.last = now
    const mem = memoryUse(parseMeminfo(p.mem))
    const stats: ServerStats = { ...this.slow, memory: mem && { used: mem.used, total: mem.total }, uptime: Number.isFinite(uptime) ? uptime : undefined }
    if (was && now.all > was.all) stats.cpu = Math.min(100, Math.max(0, ((now.busy - was.busy) / (now.all - was.all)) * 100))
    const secs = was ? now.at - was.at : 0
    // (a counter that went back — an interface made anew: nothing for this once)
    if (was && secs > 0) stats.net = { down: Math.max(0, now.down - was.down) / secs, up: Math.max(0, now.up - was.up) / secs }
    return stats
  }
}
const END = new RegExp(`^${PART}end\\r?\\n`, 'm')
const sum = (l: readonly LinkBytes[], k: 'up' | 'down') => l.reduce((a, x) => a + x[k], 0)
