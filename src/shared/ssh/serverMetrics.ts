import { sizeText } from '../sizeText'
import { DF_SETUP, DISK_PARTS, memoryUse, outputParts, parseDfLine, parseDisks, parseMeminfo, parseNetDev, partMark } from './serverStats'

/** More about one figure of the server's line, asked for only when it is clicked. */
export interface MetricDetail {
  rows: Array<{ label: string; value: string }>
  /** Its first column — a name, the others — figures. */
  table?: { head: string[]; rows: string[][] }
}
interface ServerMetric {
  label: string
  /** The `sh` script that tells it (see shCommand: no `'`, `\`, `!`). */
  script: string
  parse(parts: Record<string, string[]>): MetricDetail
}

/** At most this many lines in a table. */
const TOP = 8
const TOP_PROCESSES = 5

/** Days, hours, minutes of a number of seconds: the two biggest (`full` — all three). */
export function uptimeText(secs: number, full = false): string {
  const min = Math.floor(secs / 60)
  const parts = [`${Math.floor(min / 1440)} дн`, `${Math.floor(min / 60) % 24} ч`, `${min % 60} мин`]
  const from = min >= 1440 ? 0 : min >= 60 ? 1 : 2
  return (full ? parts.slice(from) : parts.slice(from, from ? 3 : 1)).join(' ')
}
/** Bytes a second as megabits: 0,05 · 12,3 · 940. */
export function megabits(bytes: number): string {
  const v = (bytes * 8) / 1e6
  return v.toFixed(v < 9.995 ? 2 : v < 99.95 ? 1 : 0).replace('.', ',')
}

const first = (l?: string[]) => l?.[0]?.trim() ?? ''
/** The rows that have something to say. */
const rowsOf = (list: Array<[label: string, value: string | undefined]>) => list.flatMap(([label, value]) => (value ? [{ label, value }] : []))
const tableOf = (head: string[], rows: string[][]) => (rows.length ? { head, rows } : undefined)

/** A process table (`ps`, `top`) read by its own header: the columns asked for; the last one of the table may have spaces. */
export function processRows(lines: readonly string[] = [], columns: readonly string[]): string[][] {
  const [head, ...body] = lines
  const names = head?.trim().split(/\s+/) ?? []
  const at = columns.map((c) => names.indexOf(c))
  if (at.some((i) => i < 0)) return []
  return body.map((l) => {
    const cells = l.trim().split(/\s+/)
    const last = names.length - 1
    return at.map((i) => (i === last ? cells.slice(last).join(' ') : (cells[i] ?? '')))
  })
}

/** The figures of the line, in its order: each — its name, what tells more about it, and how that is read. */
export const SERVER_METRICS = {
  host: {
    label: 'Сервер',
    script: [
      `${partMark('os')}; grep "^PRETTY_NAME=" /etc/os-release; ${partMark('kernel')}; uname -sr; ${partMark('arch')}; uname -m`,
      `${partMark('ip')}; hostname -I 2>/dev/null; ${partMark('time')}; date "+%d.%m.%Y %H:%M:%S %Z"`,
    ].join('; '),
    parse: (p) => ({
      rows: rowsOf([
        ['Система', first(p.os).replace(/^PRETTY_NAME=/, '').replace(/^"|"$/g, '')],
        ['Ядро', first(p.kernel)],
        ['Архитектура', first(p.arch)],
        ['Адреса', first(p.ip).split(/\s+/).slice(0, 4).join(', ')],
        ['Время на сервере', first(p.time)],
      ]),
    }),
  },
  cpu: {
    label: 'Процессор',
    // (top's first screen counts since the start of each process: the second one is what goes on now)
    script: [
      `${partMark('model')}; grep -m1 "^model name" /proc/cpuinfo; ${partMark('cores')}; grep -c "^cpu[0-9]" /proc/stat; ${partMark('load')}; cat /proc/loadavg`,
      `${partMark('top')}; TERM=dumb top -b -n2 -d1 2>/dev/null | awk "/^ *PID /{n++; c=0} n==2 && c++<${TOP_PROCESSES + 1}"`,
    ].join('; '),
    parse: (p) => ({
      rows: rowsOf([
        ['Модель', first(p.model).replace(/^[^:]*:\s*/, '')],
        ['Ядер', first(p.cores)],
        ['Нагрузка за 1 / 5 / 15 мин', first(p.load).split(' ').slice(0, 3).join(' / ').replace(/\./g, ',')],
      ]),
      table: tableOf(['Процесс', 'PID', 'Пользователь', 'CPU'], processRows(p.top, ['COMMAND', 'PID', 'USER', '%CPU']).map(([name, pid, user, cpu]) => [name, pid, user, `${cpu.replace('.', ',').replace('%', '')}%`])),
    }),
  },
  memory: {
    label: 'Память',
    script: `${partMark('mem')}; cat /proc/meminfo; ${partMark('ps')}; ps -eo pid,user,rss,comm --sort=-rss 2>/dev/null | head -n ${TOP_PROCESSES + 1}`,
    parse: (p) => {
      const m = parseMeminfo(p.mem)
      const use = memoryUse(m)
      return {
        rows: rowsOf([
          ['Занято', use && `${sizeText(use.used)} из ${sizeText(use.total)} (${Math.round((use.used / use.total) * 100)}%)`],
          ['Доступно', use && sizeText(use.available)],
          ['Кэш и буферы', sizeText((m.Cached ?? 0) + (m.Buffers ?? 0))],
          ['Подкачка', m.SwapTotal ? `${sizeText(m.SwapTotal - (m.SwapFree ?? 0))} из ${sizeText(m.SwapTotal)}` : 'нет'],
        ]),
        table: tableOf(['Процесс', 'PID', 'Пользователь', 'Память'], processRows(p.ps, ['COMMAND', 'PID', 'USER', 'RSS']).map(([name, pid, user, rss]) => [name, pid, user, sizeText(Number(rss) * 1024)])),
      }
    },
  },
  network: {
    label: 'Сеть',
    script: `${partMark('net')}; cat /proc/net/dev; ${partMark('addr')}; ip -o addr show scope global 2>/dev/null; ${partMark('sock')}; grep "^TCP:" /proc/net/sockstat`,
    parse: (p) => {
      // `2: eth0    inet 10.0.0.5/24 …` (a virtual one is `eth0@if5` elsewhere, here — plain)
      const addr = new Map<string, string>()
      for (const l of p.addr ?? []) {
        const m = l.match(/^\d+:\s+(\S+)\s+inet6?\s+([^\s/]+)/)
        if (m && !addr.has(m[1])) addr.set(m[1], m[2])
      }
      const links = parseNetDev(p.net)
        .filter((l) => l.name !== 'lo' && l.down + l.up > 0)
        .sort((a, b) => Number(addr.has(b.name)) - Number(addr.has(a.name)) || b.down + b.up - a.down - a.up)
      return {
        rows: rowsOf([['Соединений TCP', first(p.sock).match(/inuse (\d+)/)?.[1]]]),
        table: tableOf(['Интерфейс', 'Адрес', 'Принято', 'Отправлено'], links.slice(0, TOP).map((l) => [l.name, addr.get(l.name) ?? '—', sizeText(l.down), sizeText(l.up)])),
      }
    },
  },
  uptime: {
    label: 'Время работы',
    script: `${partMark('uptime')}; cat /proc/uptime; ${partMark('since')}; date -d "@$(( $(date +%s) - $(cut -d. -f1 /proc/uptime) ))" "+%d.%m.%Y %H:%M %Z" 2>/dev/null`,
    parse: (p) => ({
      rows: rowsOf([
        ['Работает', p.uptime && uptimeText(Number(first(p.uptime).split(' ')[0]), true)],
        ['Запущен', first(p.since)],
      ]),
    }),
  },
  user: {
    label: 'Пользователь',
    script: `${partMark('me')}; id -un; ${partMark('groups')}; id -Gn; ${partMark('who')}; who`,
    parse: (p) => ({
      rows: rowsOf([
        ['Вы', first(p.me)],
        ['Группы', first(p.groups)],
        ['Входов на сервере', String(p.who?.length ?? 0)],
      ]),
      table: tableOf(
        ['Кто', 'Терминал', 'С', 'Откуда'],
        (p.who ?? []).slice(0, TOP).flatMap((l) => {
          const m = l.trim().match(/^(\S+)\s+(\S+)\s+(.+?)(?:\s+\((.*)\))?$/)
          return m ? [[m[1], m[2], m[3], m[4] || '—']] : []
        }),
      ),
    }),
  },
  disks: {
    label: 'Диски',
    script: `${DF_SETUP}; ${DISK_PARTS}; ${partMark('inodes')}; $t $d -i 2>/dev/null`,
    parse: (p) => {
      const inodes = new Map((p.inodes ?? []).flatMap((l) => parseDfLine(l) ?? []).map((d) => [d.mount, `${d.percent}%`]))
      return {
        rows: [],
        table: tableOf(['Раздел', 'Занято', 'Всего', 'Свободно', '%', 'Inode'], parseDisks(p.disk, p.ro).map((d) => [d.mount, sizeText(d.used), sizeText(d.total), sizeText(d.free), `${d.percent}%`, inodes.get(d.mount) ?? '—'])),
      }
    },
  },
} as const satisfies Record<string, ServerMetric>
export type ServerMetricId = keyof typeof SERVER_METRICS
export const isServerMetric = (id: unknown): id is ServerMetricId => typeof id === 'string' && Object.hasOwn(SERVER_METRICS, id)

/** A metric's whole script: plain English, dots in numbers — as it is read here. */
export const metricScript = (id: ServerMetricId) => `export LC_ALL=C; ${SERVER_METRICS[id].script}`
/** What it printed → the details. */
export const metricDetail = (id: ServerMetricId, out: string): MetricDetail => SERVER_METRICS[id].parse(outputParts(out))
