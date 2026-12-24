import { afterEach, describe, expect, it, vi } from 'vitest'
import { needsPassword } from '../../src/shared/ssh/api'
import { SecretNeeded } from '../../src/main/ssh/secretNeeded'
import { connectionsOf, freePort, given, newKey, PASSWORD, sshServer, stopAll, whyFailed } from './sshServer'

/** The servers whose keys were checked. */
const checked = vi.hoisted(() => [] as string[])
vi.mock('electron', () => ({ safeStorage: {}, dialog: {}, app: {}, shell: {} }))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async (host: string, port: number) => (checked.push(`${host}:${port}`), true) }))
afterEach(() => {
  stopAll()
  checked.length = 0
})

const through = (hopPort: number, port: number) => [
  { id: 'hop', name: 'Hop', port: hopPort, user: 'h' },
  { id: 's', port, via: 'hop' },
]
const BOTH = { 'hop/password': PASSWORD, 's/password': PASSWORD }

describe('a connection through another host', () => {
  it('goes through it; each host\'s key is checked by its own address; passing through is no work there', async () => {
    const [hop, end] = [await sshServer(), await sshServer()]
    const { c, opened, uses } = connectionsOf(through(hop.port, end.port), { ...BOTH })
    const shell = await c.shell('s', 80, 24)
    expect(String(await new Promise((ok) => shell.once('data', ok)))).toBe('$ ')
    expect(checked).toEqual([`127.0.0.1:${hop.port}`, `127.0.0.1:${end.port}`])
    expect([opened, Object.keys(uses)]).toEqual([['s'], ['s']])
    // the person's own work there afterwards — over the same connection
    await c.connect('hop')
    expect([opened, hop.seen.connections]).toEqual([['s', 'hop'], 1])
  })
  it('a secret is asked for the host that needs it, and never goes to the other', async () => {
    const [hop, end] = [await sshServer(), await sshServer()]
    const { c } = connectionsOf(through(hop.port, end.port), { 's/password': 'the end\'s own' })
    const first = (await c.connect('s').catch((e: unknown) => e)) as SecretNeeded
    expect(first).toBeInstanceOf(SecretNeeded)
    expect([first.ask.sessionId, first.ask.reason.includes('h@127.0.0.1')]).toEqual(['hop', true])
    const second = (await c.connect('s', given(PASSWORD, false, 'hop')).catch((e: unknown) => e)) as SecretNeeded
    expect([second.ask.sessionId, second.ask.reason.includes('u@127.0.0.1')]).toEqual(['s', true])
    await c.connect('s', [...given(PASSWORD, false, 'hop'), ...given(PASSWORD)])
    expect(hop.seen.passwords).toEqual([PASSWORD])
    expect(end.seen.passwords).toEqual(['the end\'s own', PASSWORD])
  })
  it('each signs in its own way: a password there, a key here', async () => {
    const k = newKey()
    const { writeFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { testDir } = await import('../testTemp')
    const file = join(testDir('ssh-via-'), 'id')
    writeFileSync(file, k.private)
    const [hop, end] = [await sshServer(), await sshServer({ offers: ['publickey'], knows: k.public })]
    const [h, s] = through(hop.port, end.port)
    await connectionsOf([h, { ...s, auth: 'key', keyFile: file }], { 'hop/password': PASSWORD }).c.connect('s')
    expect([hop.seen.methods, end.seen.passwords]).toEqual([['password'], []])
  })
  it('two hosts on the way', async () => {
    const [a, b, end] = [await sshServer(), await sshServer(), await sshServer()]
    const { c } = connectionsOf(
      [{ id: 'a', port: a.port }, { id: 'b', port: b.port, via: 'a' }, { id: 's', port: end.port, via: 'b' }],
      { 'a/password': PASSWORD, 'b/password': PASSWORD, 's/password': PASSWORD },
    )
    await c.connect('s')
    expect([a, b, end].map((x) => x.seen.connections)).toEqual([1, 1, 1])
  })
  it('it is held while used, and let go after', async () => {
    const [hop, end] = [await sshServer(), await sshServer()]
    const { c, closed } = connectionsOf(through(hop.port, end.port), { ...BOTH })
    await c.connect('s')
    expect([c.inUse('hop'), c.inUse('s')]).toEqual([true, false])
    c.close('s', 'хватит')
    expect([c.inUse('hop'), closed]).toEqual([false, [{ id: 's', reason: 'хватит' }]])
  })
  it('its connection lost: the one through it ends, saying why', async () => {
    const [hop, end] = [await sshServer(), await sshServer()]
    const { c, closed } = connectionsOf(through(hop.port, end.port), { ...BOTH })
    await c.connect('s')
    hop.cut()
    await vi.waitFor(() => expect(closed).toHaveLength(2))
    expect(closed.map((x) => x.id)).toEqual(['s', 'hop'])
    expect(closed[0].reason).toContain('прервана связь через «Hop»')
  })
  it('what went wrong on the way names the host: refused by it, not reachable from it, a circle', async () => {
    const hop = await sshServer({ closed: true })
    const why = await whyFailed(connectionsOf(through(hop.port, 1), { ...BOTH }).c.connect('s'))
    expect(why).toMatch(/Через «Hop»: сервер (запрещает|не смог)/)
    const open = await sshServer()
    const dead = await freePort()
    const { c } = connectionsOf(through(open.port, dead), { ...BOTH })
    expect(await whyFailed(c.connect('s'))).toContain(`Через «Hop»: сервер не смог подключиться к 127.0.0.1:${dead}`)
    // (the way there is let go: nothing holds it for a connection that was not made)
    expect(c.inUse('hop')).toBe(false)
    const round = connectionsOf([{ id: 'a', name: 'A', via: 'b' }, { id: 'b', name: 'B', via: 'a' }]).c
    const circle = await whyFailed(round.connect('a'))
    expect([circle, needsPassword(circle)]).toEqual(['Подключение идёт по кругу: A → B → A', false])
  })
})
