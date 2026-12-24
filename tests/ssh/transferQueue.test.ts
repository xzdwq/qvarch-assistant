import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { eachLimited } from '../../src/shared/eachLimited'
import { copyFile, type CopyEnds } from '../../src/shared/ssh/copyFile'
import { transferEnded, trimEnded, type Transfer } from '../../src/shared/ssh/transfers'
import { TransferQueue } from '../../src/main/ssh/transferQueue'
import type { SshConnections } from '../../src/main/ssh/sshConnections'
import { testDir } from '../testTemp'
import { DENIED, fakeSftp, LINK_TO, type FakeNode } from './fakeSftp'

/** The two ends of a copy in memory: the source says `says` bytes, has `has`. */
function ends(has: Buffer, says: () => number) {
  const out = Buffer.alloc(has.length)
  let reads = 0
  const e: CopyEnds = {
    size: async () => says(),
    read: async (buf, off, len, at) => (reads++, has.subarray(at, at + len).copy(buf, off)),
    write: async (buf, len, at) => void Buffer.from(buf.buffer, buf.byteOffset, len).copy(out, at),
  }
  return { e, out, reads: () => reads }
}

describe('a file copied by pieces', () => {
  const body = Buffer.from(Array.from({ length: 200_000 }, (_, i) => i % 251))
  it('arrives whole, the progress ends at its size', async () => {
    const s = ends(body, () => body.length)
    let last = 0
    expect(await copyFile(s.e, (n) => (last = n))).toBe(body.length)
    expect(s.out.equals(body)).toBe(true)
    expect(last).toBe(body.length)
  })
  it('became shorter meanwhile — an error, not reading for ever', async () => {
    let asked = 0
    const s = ends(body.subarray(0, 100_000), () => (asked++ ? 100_000 : 200_000))
    await expect(copyFile(s.e, () => undefined)).rejects.toThrow('стал короче')
    expect(s.reads()).toBeLessThan(50)
  })
  it('one that says more than it has (a system file) — copied to its real end', async () => {
    const s = ends(body.subarray(0, 50), () => 4096)
    expect(await copyFile(s.e, () => undefined)).toBe(50)
  })
})

describe('several at a time', () => {
  it('no more than the limit; the first failure starts no more and is thrown', async () => {
    let now = 0
    let most = 0
    await eachLimited(Array.from({ length: 20 }), 4, async () => {
      most = Math.max(most, ++now)
      await new Promise((r) => setTimeout(r, 1))
      now--
    })
    expect(most).toBe(4)
    const done: number[] = []
    await expect(eachLimited([1, 2, 3, 4, 5, 6], 2, async (n) => {
      await new Promise((r) => setTimeout(r, 1))
      if (n === 2) throw new Error('two')
      done.push(n)
    })).rejects.toThrow('two')
    expect(done.length).toBeLessThan(5)
  })
})

/** A queue over a fake server; how many channels it opened. */
function queueOver(tree: { [name: string]: FakeNode }) {
  const f = fakeSftp(tree)
  let opened = 0
  let held = 0
  const conns = {
    sftp: async () => f.sftp,
    ownSftp: async () => (opened++, f.sftp),
    hold: () => (held++, () => held--),
  }
  const q = new TransferQueue(conns as unknown as SshConnections, () => undefined)
  const ended = () => vi.waitFor(() => expect(q.transfers().every((t) => transferEnded(t))).toBe(true))
  return { q, ended, opened: () => opened, held: () => held }
}
const states = (list: readonly Transfer[]) => Object.fromEntries(list.map((t) => [t.name, t.state]))

describe('a folder downloaded', () => {
  it('a subfolder that cannot be read is a failed line; the rest arrives', async () => {
    const to = testDir('ssh-down-')
    const s = queueOver({ a: { '1.txt': 'one', priv: DENIED, 'z.txt': 'zed' } })
    await s.q.download('s', ['/a'], to)
    await s.ended()
    expect(states(s.q.transfers())).toEqual({ '1.txt': 'done', priv: 'failed', 'z.txt': 'done' })
    expect(readFileSync(join(to, 'a', 'z.txt'), 'utf8')).toBe('zed')
    expect(readdirSync(join(to, 'a')).filter((n) => n.endsWith('.part'))).toEqual([])
    await vi.waitFor(() => expect(s.held()).toBe(0))
  })
  it('links are not followed — and said so', async () => {
    const s = queueOver({ a: { f: 'x', l1: LINK_TO, l2: LINK_TO } })
    await s.q.download('s', ['/a'], testDir('ssh-links-'))
    await s.ended()
    const skipped = s.q.transfers().filter((t) => t.state === 'skipped')
    expect(skipped).toHaveLength(1)
    expect(skipped[0].error).toContain('(2): l1, l2')
  })
  it('many small files go over a few channels', async () => {
    const s = queueOver({ a: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, 'x'])) })
    await s.q.download('s', ['/a'], testDir('ssh-many-'))
    await s.ended()
    expect(s.opened()).toBeLessThanOrEqual(6)
  })
  it('all of one session stopped and cleared: another one\'s go on', async () => {
    const to = testDir('ssh-two-')
    const s = queueOver({ a: { f: 'x' }, b: { g: 'y' } })
    await Promise.all([s.q.download('one', ['/a'], to), s.q.download('two', ['/b'], to)])
    s.q.cancel(undefined, 'one')
    await s.ended()
    expect(states(s.q.transfers())).toEqual({ f: 'cancelled', g: 'done' })
    s.q.clearEnded('one')
    expect(s.q.transfers().map((t) => t.name)).toEqual(['g'])
    expect(existsSync(join(to, 'b', 'g'))).toBe(true)
  })
  it('the newest ended ones stay in the list', () => {
    const t = (id: string) => ({ id, state: 'skipped' }) as Transfer
    expect(trimEnded([t('1'), t('2')], 1).map((x) => x.id)).toEqual(['2'])
  })
})
