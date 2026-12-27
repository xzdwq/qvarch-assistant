import { describe, expect, it } from 'vitest'
import { isServerMetric, megabits, metricDetail, metricScript, processRows, SERVER_METRICS, uptimeText, type ServerMetricId } from '../../src/shared/ssh/serverMetrics'

const ids = Object.keys(SERVER_METRICS) as ServerMetricId[]

describe("a figure's details", () => {
  it('every script fits in single quotes of any login shell; nothing printed breaks nothing', () => {
    for (const id of ids) {
      expect(metricScript(id), id).not.toMatch(/['\\!\n]/)
      expect(() => metricDetail(id, ''), id).not.toThrow()
    }
    expect(isServerMetric('toString')).toBe(false)
  })
  it('the server', () => {
    const d = metricDetail('host', '#qa-os\nPRETTY_NAME="Some Linux 12"\n#qa-kernel\nLinux 6.1\n#qa-arch\nx86_64\n#qa-ip\n10.0.0.5 fe80::1 \n#qa-time\n27.12.2026 10:00:00 UTC\n')
    expect(d.rows.map((r) => r.value)).toEqual(['Some Linux 12', 'Linux 6.1', 'x86_64', '10.0.0.5, fe80::1', '27.12.2026 10:00:00 UTC'])
  })
  it('the processor: its busiest now', () => {
    const d = metricDetail('cpu', '#qa-model\nmodel name\t: Fast CPU @ 2.0GHz\n#qa-cores\n4\n#qa-load\n0.10 0.20 0.30 1/200 999\n#qa-top\n    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n     42 app       20   0  100000  50000   1000 S  12.5   1.0   0:01.00 web worker\n')
    expect(d.rows.map((r) => r.value)).toEqual(['Fast CPU @ 2.0GHz', '4', '0,10 / 0,20 / 0,30'])
    expect(d.table?.rows).toEqual([['web worker', '42', 'app', '12,5%']])
    // (busybox writes the sign itself)
    expect(metricDetail('cpu', '#qa-top\n  PID  PPID USER     STAT   VSZ %VSZ CPU %CPU COMMAND\n    7     1 root     S     1700   0%   3   2% sh -c x\n').table?.rows).toEqual([['sh -c x', '7', 'root', '2%']])
  })
  it('a process table without the columns asked for — none', () => {
    expect(processRows(['PID USER COMMAND', '1 root init'], ['COMMAND', '%CPU'])).toEqual([])
    expect(processRows([], ['COMMAND'])).toEqual([])
  })
  it('memory, no swap', () => {
    const d = metricDetail('memory', '#qa-mem\nMemTotal: 4194304 kB\nMemAvailable: 2097152 kB\nCached: 1048576 kB\nSwapTotal: 0 kB\n#qa-ps\n  PID USER       RSS COMMAND\n    7 db     1048576 dbserver\n')
    expect(d.rows.map((r) => r.value)).toEqual(['2,0 ГБ из 4,0 ГБ (50%)', '2,0 ГБ', '1,0 ГБ', 'нет'])
    expect(d.table?.rows).toEqual([['dbserver', '7', 'db', '1,0 ГБ']])
  })
  it('the network: interfaces with an address first', () => {
    const line = (n: string, down: number, up: number) => `${n}: ${down} 0 0 0 0 0 0 0 ${up} 0 0 0 0 0 0 0`
    const d = metricDetail('network', `#qa-net\n${line('lo', 9, 9)}\n${line('veth1', 4096, 4096)}\n${line('eth0', 2048, 1024)}\n${line('idle0', 0, 0)}\n#qa-addr\n2: eth0    inet 10.0.0.5/24 brd 10.0.0.255 scope global eth0\n#qa-sock\nTCP: inuse 12 orphan 0\n`)
    expect(d.rows).toEqual([{ label: 'Соединений TCP', value: '12' }])
    expect(d.table?.rows).toEqual([['eth0', '10.0.0.5', '2,0 КБ', '1,0 КБ'], ['veth1', '—', '4,0 КБ', '4,0 КБ']])
  })
  it('who is there: with and without where from', () => {
    const d = metricDetail('user', '#qa-me\nme\n#qa-groups\nme sudo\n#qa-who\nme pts/0 2026-12-27 10:11 (10.0.0.9)\nroot tty1 Dec 27 09:00\n')
    expect(d.table?.rows).toEqual([['me', 'pts/0', '2026-12-27 10:11', '10.0.0.9'], ['root', 'tty1', 'Dec 27 09:00', '—']])
  })
  it('disks with their inodes (a file system without them — a dash)', () => {
    const d = metricDetail('disks', '#qa-ro\n#qa-disk\n/dev/a 2048 1024 1024 50% /\n/dev/b 1024 0 1024 0% /b\n#qa-inodes\n/dev/a 100 7 93 7% /\n/dev/b 0 0 0 - /b\n')
    expect(d.table?.rows).toEqual([['/', '1,0 МБ', '2,0 МБ', '1,0 МБ', '50%', '7%'], ['/b', '0 Б', '1,0 МБ', '1,0 МБ', '0%', '—']])
  })
  it('times and speeds in words', () => {
    expect([30, 3700, 90_000, 415 * 86_400].map((s) => uptimeText(s))).toEqual(['0 мин', '1 ч 1 мин', '1 дн', '415 дн'])
    expect(uptimeText(90_000, true)).toBe('1 дн 1 ч 0 мин')
    expect([6250, 1_249_900, 1_500_000, 12_499_000, 125_000_000].map(megabits)).toEqual(['0,05', '10,0', '12,0', '100', '1000'])
  })
})
