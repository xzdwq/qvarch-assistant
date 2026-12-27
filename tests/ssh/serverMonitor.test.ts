import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientChannel } from 'ssh2'
import { ServerMonitor } from '../../src/main/ssh/serverMonitor'
import type { ServerStats } from '../../src/shared/ssh/serverStats'
import { connectionsOf, given, PASSWORD, sshServer, stopAll } from './sshServer'

vi.mock('electron', () => ({}))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async () => true }))
afterEach(stopAll)

const READING = '#qa-cpu\ncpu 1 0 1 8 0\n#qa-uptime\n5.0 1\n#qa-host\nsrv\n#qa-end\n'
/** A channel of the test's own: what it is told to print; closed — told as ssh2 tells. */
class FakeChannel extends EventEmitter {
  stderr = new EventEmitter()
  closed = false
  close(): void {
    if (this.closed) return
    this.closed = true
    this.emit('close')
  }
}
function monitor(o: { refused?: boolean; first?: number } = {}) {
  const opened: Array<{ id: string; ch: FakeChannel }> = []
  const told: Array<[string, ServerStats | null]> = []
  const state = { up: true }
  const conns = {
    connected: () => state.up,
    execThere: async (id: string) => {
      if (o.refused) throw new Error('no channels')
      const ch = new FakeChannel()
      opened.push({ id, ch })
      return ch as unknown as ClientChannel
    },
  }
  const m = new ServerMonitor(conns, (id, s) => void told.push([id, s]), { first: o.first ?? 1000, again: 5 })
  return { m, opened, told, state }
}
const soon = (ms = 0) => new Promise((ok) => setTimeout(ok, ms))

describe('the watched server', () => {
  it('its figures told; another one watched — the first channel closed, nothing more from it', async () => {
    const { m, opened, told } = monitor()
    m.watch('a')
    m.watch('a')
    await soon()
    expect(opened).toHaveLength(1)
    opened[0].ch.emit('data', Buffer.from(READING))
    expect(told).toMatchObject([['a', { host: 'srv' }]])
    m.watch('b')
    await soon()
    expect(opened[0].ch.closed).toBe(true)
    opened[0].ch.emit('data', Buffer.from(READING))
    expect(told).toHaveLength(1)
    m.watch()
    expect(opened[1].ch.closed).toBe(true)
    expect(told).toHaveLength(1)
  })
  it('no longer wanted before the channel opened — closed at once', async () => {
    const { m, opened, told } = monitor()
    m.watch('a')
    m.watch()
    await soon()
    expect(opened[0].ch.closed).toBe(true)
    expect(told).toEqual([])
  })
  it('refused, ended without a figure or silent — it does not tell, not tried again', async () => {
    const no = monitor({ refused: true })
    no.m.watch('a')
    await soon()
    expect(no.told).toEqual([['a', null]])
    const ended = monitor()
    ended.m.watch('a')
    await soon()
    ended.opened[0].ch.close()
    const silent = monitor({ first: 5 })
    silent.m.watch('a')
    await soon(40)
    for (const x of [ended, silent]) {
      expect(x.told).toEqual([['a', null]])
      expect(x.opened).toHaveLength(1)
    }
  })
  it('broken off while the connection lives — begun again; the connection gone — not', async () => {
    const { m, opened, told, state } = monitor()
    m.watch('a')
    await soon()
    opened[0].ch.emit('data', Buffer.from(READING))
    opened[0].ch.close()
    await soon(40)
    expect(opened).toHaveLength(2)
    opened[1].ch.emit('data', Buffer.from(READING))
    state.up = false
    opened[1].ch.close()
    await soon(40)
    expect(opened).toHaveLength(2)
    expect(told.at(-1)).toEqual(['a', null])
    m.watch()
  })
})

describe('a command over the connection that is there', () => {
  it('no connection — refused, none made', async () => {
    const srv = await sshServer()
    const { c } = connectionsOf([{ port: srv.port }])
    await expect(c.execThere('s', 'x')).rejects.toThrow('Нет соединения')
    expect(srv.seen.connections).toBe(0)
    await c.connect('s', given(PASSWORD))
    expect(c.connected('s')).toBe(true)
  })
})
