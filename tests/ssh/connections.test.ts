import type { ClientChannel } from 'ssh2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { needsPassword } from '../../src/shared/ssh/api'
import { connectionsOf, given, PASSWORD, sshServer, stopAll, whyFailed } from './sshServer'

/** The question about the server's key: answered yes when `asked` settles (known_hosts of this PC is not touched). */
const hostKey = vi.hoisted(() => ({ asked: Promise.resolve() as Promise<void> }))
vi.mock('electron', () => ({ safeStorage: {}, dialog: {}, app: {}, shell: {} }))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async () => (await hostKey.asked, true) }))
afterEach(() => {
  stopAll()
  hostKey.asked = Promise.resolve()
})

/** The connections of one session `s`, the password kept for it. */
const connections = (port: number, password?: string) => connectionsOf([{ port }], password ? { 's/password': password } : {})

describe('signing in to a server', () => {
  it('a wrong password is sent once, never again by itself, and a new one may be given', async () => {
    const srv = await sshServer()
    const { c, kept } = connections(srv.port, 'wrong')
    const why = await whyFailed(c.connect('s'))
    expect([needsPassword(why), why.includes('не подошёл')]).toEqual([true, true])
    expect(needsPassword(await whyFailed(c.connect('s')))).toBe(true)
    expect(srv.seen.methods).toEqual(['password'])
    await c.connect('s', given(PASSWORD, true))
    expect(kept['s/password']).toBe(PASSWORD)
  })
  it('a password typed and not asked to be kept is not', async () => {
    const srv = await sshServer()
    const { c, kept } = connections(srv.port)
    await c.connect('s', given(PASSWORD))
    expect(kept).toEqual({})
  })
  it('a server with questions only is signed in to as well', async () => {
    const srv = await sshServer({ offers: ['keyboard-interactive'] })
    await connections(srv.port, PASSWORD).c.connect('s')
    expect(srv.seen.methods).toEqual(['keyboard-interactive'])
  })
  it('a server that takes no password says so (another one is not asked for)', async () => {
    const srv = await sshServer({ offers: ['publickey'] })
    const why = await whyFailed(connections(srv.port, PASSWORD).c.connect('s'))
    expect(why).toContain('не принимает вход по паролю')
    expect(needsPassword(why)).toBe(false)
  })
})

describe('one connection for a session', () => {
  it('a second sign-in leaves the open shell alone', async () => {
    const srv = await sshServer()
    const { c, closed } = connections(srv.port)
    await c.connect('s', given(PASSWORD))
    const shell: ClientChannel = await c.shell('s', 80, 24)
    let ended = false
    shell.on('close', () => (ended = true)).resume()
    await c.connect('s', given(PASSWORD))
    await new Promise((r) => setTimeout(r, 200))
    expect([ended, closed, srv.seen.connections]).toEqual([false, [], 1])
  })
  it('two at once: both end — with one connection, or with the right password after the wrong', async () => {
    const srv = await sshServer({ thinks: 100 })
    const a = connections(srv.port).c
    await Promise.all([a.connect('s', given(PASSWORD)), a.connect('s', given(PASSWORD))])
    expect(srv.seen.connections).toBe(1)
    const b = connections(srv.port).c
    const wrong = whyFailed(b.connect('s', given('wrong')))
    await b.connect('s', given(PASSWORD))
    expect(needsPassword(await wrong)).toBe(true)
  })
  it('closed for a new address: whoever waits is told, the next call goes to the new server', async () => {
    const [was, now] = [await sshServer(), await sshServer()]
    const { c, sessions, closed } = connections(was.port, PASSWORD)
    await c.connect('s')
    expect(c.inUse('s')).toBe(false)
    const release = c.hold('s')
    expect(c.inUse('s')).toBe(true)
    release()
    sessions[0].port = now.port
    c.close('s', 'адрес изменён')
    expect(closed).toEqual([{ id: 's', reason: 'адрес изменён' }])
    await c.connect('s')
    expect(now.seen.connections).toBe(1)
    const slow = await sshServer({ thinks: 5000 })
    const d = connections(slow.port, PASSWORD).c
    const waiting = whyFailed(d.connect('s'))
    await vi.waitFor(() => expect(d.inUse('s')).toBe(true))
    d.close('s', 'адрес изменён')
    expect(await waiting).toBe('адрес изменён')
  })
  it('the time to connect does not run while the server\'s key is being looked at', async () => {
    const srv = await sshServer()
    let yes = () => undefined as void
    hostKey.asked = new Promise<void>((ok) => (yes = ok))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let end = ''
      const p = connections(srv.port, PASSWORD).c.connect('s').then(() => (end = 'in'), (e: Error) => (end = e.message))
      // (real time for the network: the question is reached)
      for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r))
      await vi.waitUntil(() => vi.getTimerCount() === 0 || end, { timeout: 5000 })
      vi.advanceTimersByTime(60_000)
      await new Promise((r) => setImmediate(r))
      expect(end).toBe('')
      yes()
      vi.useRealTimers()
      await p
      expect(end).toBe('in')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('when the person worked on the server', () => {
  it('the start is kept with the sign-in, a failed one changes nothing, a broken connection is the end', async () => {
    const srv = await sshServer()
    const { c, uses, work, closed } = connections(srv.port, 'wrong')
    await whyFailed(c.connect('s'))
    expect(uses).toEqual({})
    await c.connect('s', given(PASSWORD))
    expect(uses.s).toMatchObject({ from: expect.any(Number) })
    expect([uses.s.to, work.active('s')]).toEqual([undefined, false])
    const release = c.hold('s')
    expect(work.active('s')).toBe(true)
    srv.cut()
    await vi.waitFor(() => expect(closed).toHaveLength(1))
    release()
    expect(uses.s.to).toBeGreaterThanOrEqual(uses.s.from)
    expect(work.active('s')).toBe(false)
  })
})
