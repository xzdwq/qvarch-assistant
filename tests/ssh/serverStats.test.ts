import { describe, expect, it } from 'vitest'
import { sizeText, usedOfText } from '../../src/shared/sizeText'
import { loadLevel, memoryUse, parseDisks, parseMeminfo, parseNetDev, STATS_COMMAND, StatsReader } from '../../src/shared/ssh/serverStats'

const KB = 1024
const netDev = (eth: [number, number], docker = 0) =>
  ['Inter-|   Receive  |  Transmit', ' face |bytes packets errs|bytes', `    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0`, `  eth0:${eth[0]} 1 0 0 0 0 0 0 ${eth[1]} 1 0 0 0 0 0 0`, `docker0: ${docker} 1 0 0 0 0 0 0 ${docker} 1 0 0 0 0 0 0`].join('\n')
/** One reading as the loop prints it. */
const reading = (o: { cpu: string; at: number; net?: string; slow?: string }) =>
  `#qa-cpu\ncpu  ${o.cpu}\n#qa-mem\nMemTotal: 4000 kB\nMemFree: 100 kB\nMemAvailable: 3000 kB\n#qa-net\n${o.net ?? netDev([0, 0])}\n#qa-uptime\n${o.at} 1.0\n${o.slow ?? ''}#qa-end\n`
const SLOW = '#qa-host\nsrv-01\n#qa-user\nme\n#qa-links\neth0\n#qa-ro\n#qa-disk\nFilesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 1000 410 590 41% /\n'

describe('the server figures', () => {
  it('the script fits in single quotes of any login shell', () => {
    const inside = STATS_COMMAND.replace(/^exec sh -c '/, '').replace(/'$/, '')
    expect(inside).not.toMatch(/['\\!\n]/)
  })
  it('the first reading has no shares; the second — processor and network by the difference', () => {
    const r = new StatsReader()
    const a = r.feed(`Welcome!\n${reading({ cpu: '100 0 100 800 0 0 0 0 0 0', at: 10, slow: SLOW })}`)
    expect(a).toMatchObject({ host: 'srv-01', user: 'me', uptime: 10, memory: { used: 1000 * KB, total: 4000 * KB }, disks: [{ mount: '/', percent: 41 }] })
    expect(a?.cpu).toBeUndefined()
    expect(a?.net).toBeUndefined()
    // 100 busy of 400 more ticks; docker's traffic is not counted again
    const b = r.feed(reading({ cpu: '150 0 150 1050 50 0 0 0 0 0', at: 12, net: netDev([2000, 1000], 5000) }))
    expect(b?.cpu).toBe(25)
    expect(b?.net).toEqual({ down: 1000, up: 500 })
    // the slow part is kept between its readings
    expect(b?.host).toBe('srv-01')
    expect(b?.disks).toHaveLength(1)
  })
  it('the load by the percent shown', () => {
    expect([0, 49.4, 49.5, 74, 75, 89, 89.6, 100].map(loadLevel)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high', 'full', 'full'])
  })
  it('memory taken: the unit of the whole, one width', () => {
    const GB = 1024 ** 3
    expect([0.05, 0.47, 9.94, 9.96, 18.6].map((v) => usedOfText(v * GB, 19 * GB))).toEqual(['0,1 / 19 ГБ', '0,5 / 19 ГБ', '9,9 / 19 ГБ', ' 10 / 19 ГБ', ' 19 / 19 ГБ'])
    expect(usedOfText(90 * GB, 125 * GB)).toBe(' 90 / 125 ГБ')
    expect(sizeText(1536)).toBe('1,5 КБ')
  })
  it('cut anywhere — the same figures', () => {
    const text = reading({ cpu: '100 0 100 800 0', at: 10, slow: SLOW }) + reading({ cpu: '150 0 150 1100 0', at: 12 })
    const whole = new StatsReader().feed(text)
    const r = new StatsReader()
    const last = [...text].map((c) => r.feed(c)).filter(Boolean)
    expect(last).toHaveLength(2)
    expect(last[1]).toEqual(whole)
  })
  it('no hardware interfaces (a container) — all but the loopback; a counter gone back — nothing', () => {
    const r = new StatsReader()
    r.feed(reading({ cpu: '1 0 1 8 0', at: 10, net: netDev([5000, 100]) }))
    expect(r.feed(reading({ cpu: '2 0 2 16 0', at: 12, net: netDev([1000, 300]) }))?.net).toEqual({ down: 0, up: 100 })
  })
  it('something else printed — no figures', () => {
    expect(new StatsReader().feed("'exec' is not recognized\n#qa-end\n")).toBeUndefined()
  })
  it('an old kernel without MemAvailable', () => {
    const m = parseMeminfo(['MemTotal:  1000 kB', 'MemFree: 100 kB', 'Buffers: 50 kB', 'Cached: 250 kB'])
    expect(memoryUse(m)).toEqual({ total: 1000 * KB, available: 400 * KB, used: 600 * KB })
    expect(memoryUse({})).toBeUndefined()
  })
  it('interfaces: a name stuck to its number, headers skipped', () => {
    expect(parseNetDev(netDev([7, 8]).split('\n'))).toEqual([{ name: 'lo', down: 999, up: 999 }, { name: 'eth0', down: 7, up: 8 }, { name: 'docker0', down: 0, up: 0 }])
  })
  it('disks: devices once, read-only images and memory ones left out, the root first, then the fullest', () => {
    const df = [
      'Filesystem 1024-blocks Used Available Capacity Mounted on',
      'tmpfs 100 1 99 1% /run',
      '/dev/sda2 100 14 86 14% /boot',
      '/dev/loop0 50 50 0 100% /snap/core/1',
      '/dev/mapper/vg-data 100 90 10 90% /mnt/my data',
      '/dev/sda1 1000 410 590 41% /',
      '/dev/sda2 100 14 86 14% /var/lib/boot-copy',
      '/dev/sdc 100 100 0 100% /iso disk',
    ]
    const ro = ['/dev/loop0 /snap/core/1 squashfs ro,nodev 0 0', '/dev/sdc /iso\\040disk iso9660 ro,relatime 0 0']
    expect(parseDisks(df, ro).map((d) => `${d.mount} ${d.percent}`)).toEqual(['/ 41', '/mnt/my data 90', '/boot 14'])
    expect(parseDisks(['overlay 100 20 80 20% /'], [])).toHaveLength(1)
  })
})
