import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ForwardStatus, PortForward } from '../../src/shared/ssh/forwards'
import { needsPassword } from '../../src/shared/ssh/api'
import { PortForwards } from '../../src/main/ssh/portForwards'
import { connectionsOf, echo, freePort, onStop, PASSWORD, sshServer, stopAll, talk, whyFailed, type ServerOptions } from './sshServer'

vi.mock('electron', () => ({ safeStorage: {}, dialog: {}, app: {}, shell: {} }))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async () => true }))
afterEach(stopAll)

const forward = (f: Partial<PortForward>): PortForward => ({ id: 'f', dir: 'local', bind: '127.0.0.1', port: 0, toHost: '127.0.0.1', toPort: 0, auto: false, ...f })
async function setup(o?: ServerOptions, kept: Record<string, string> = { 's/password': PASSWORD }) {
  const srv = await sshServer(o)
  const made = connectionsOf([{ port: srv.port }], kept)
  let last: ForwardStatus[] = []
  const p = new PortForwards(made.c, (l) => (last = l))
  onStop(() => p.stopAll())
  return { srv, p, ...made, last: () => last }
}

describe('port forwards', () => {
  for (const dir of ['local', 'remote'] as const)
    it(`${dir}: the port leads there; off — the port is free, the connection let go`, async () => {
      const { p, c, last } = await setup()
      const [port, toPort] = [await freePort(), await echo('there')]
      await p.start('s', forward({ dir, port, toPort }))
      expect(last()).toEqual([{ sessionId: 's', id: 'f', state: 'on', error: undefined }])
      expect(await Promise.all([talk(port, 'a'), talk(port, 'b')])).toEqual(['there:a', 'there:b'])
      expect(c.inUse('s')).toBe(true)
      p.stop('s', 'f')
      expect([last(), c.inUse('s')]).toEqual([[], false])
      await vi.waitFor(async () => expect(await talk(port, 'c')).toBe(''))
      // and it may be switched on again
      await p.start('s', forward({ dir, port, toPort }))
      expect(await talk(port, 'd')).toBe('there:d')
    })
  it('a busy port: said so, the others and the connection go on', async () => {
    const { p, last } = await setup()
    const [busy, free] = [await echo('busy'), await freePort()]
    await p.start('s', forward({ id: 'ok', port: free, toPort: busy }))
    await p.start('s', forward({ id: 'l', port: busy, toPort: busy }))
    await p.start('s', forward({ id: 'r', dir: 'remote', port: busy, toPort: busy }))
    expect(last().map((f) => [f.id, f.state])).toEqual([['ok', 'on'], ['l', 'failed'], ['r', 'failed']])
    expect(last()[1].error).toContain('порт уже занят')
    expect(last()[2].error).toContain('сервер не открыл порт')
    expect(await talk(free, 'x')).toBe('busy:x')
  })
  it('a connection that gets nowhere ends alone, and the forward tells why until one gets through', async () => {
    const { p, last } = await setup()
    const [port, dead] = [await freePort(), await freePort()]
    await p.start('s', forward({ port, toPort: dead }))
    expect(await talk(port, 'x')).toBe('')
    expect([last()[0].state, last()[0].error]).toEqual(['on', `сервер не смог подключиться к 127.0.0.1:${dead}`])
  })
  it('the server forbids it: a local one says so at the first connection, a remote one at once', async () => {
    const { p, last } = await setup({ closed: true })
    const port = await freePort()
    await p.start('s', forward({ dir: 'remote', port: await freePort(), toPort: 1 }))
    expect(last()[0]).toMatchObject({ state: 'failed', error: expect.stringContaining('запрещён') })
    await p.start('s', forward({ id: 'l', port, toPort: 1 }))
    await talk(port, 'x')
    expect(last()[1].error).toBeTruthy()
  })
  it('the connection lost: shown stopped with the reason, the port free', async () => {
    const { srv, p, closed, last } = await setup()
    const [port, toPort] = [await freePort(), await echo('there')]
    await p.start('s', forward({ port, toPort }))
    srv.cut()
    await vi.waitFor(() => expect(closed).toHaveLength(1))
    p.lost('s', closed[0].reason)
    expect(last()).toEqual([{ sessionId: 's', id: 'f', state: 'failed', error: 'остановлен: соединение закрыто' }])
    await vi.waitFor(async () => expect(await talk(port, 'x')).toBe(''))
  })
  it('edited: one removed is stopped, one changed goes on as it is now, one that is off stays off', async () => {
    const { p, last } = await setup()
    const [a, b, toPort] = [await freePort(), await freePort(), await echo('there')]
    await p.start('s', forward({ port: a, toPort }))
    p.edited('s', [forward({ port: b, toPort }), forward({ id: 'off', port: a, toPort })])
    await vi.waitFor(() => expect(last()).toMatchObject([{ id: 'f', state: 'on' }]))
    expect([await talk(a, 'x'), await talk(b, 'x')]).toEqual(['', 'there:x'])
    p.edited('s', [])
    expect(last()).toEqual([])
  })
  it('a password needed is asked for, not shown as a failure; switched off while connecting — stays off', async () => {
    const { p, last } = await setup({}, {})
    expect(needsPassword(await whyFailed(p.start('s', forward({ port: 1, toPort: 1 }))))).toBe(true)
    expect(last()).toEqual([])
    const slow = await setup({ thinks: 100 })
    const starting = slow.p.start('s', forward({ port: await freePort(), toPort: 1 }))
    expect(slow.last()[0].state).toBe('starting')
    slow.p.stop('s', 'f')
    await starting
    expect([slow.last(), slow.c.inUse('s')]).toEqual([[], false])
  })
})
