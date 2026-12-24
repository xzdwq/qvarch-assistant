import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SSH_OTHERS_VIA, type SshEventArgs } from '../../src/shared/ssh/api'
import type { SshSessionInput } from '../../src/shared/ssh/sessions'
import { SshService } from '../../src/main/ssh/sshService'
import { testDir } from '../testTemp'
import { echo, freePort, given, onStop, PASSWORD, sshServer, stopAll, talk } from './sshServer'

vi.mock('electron', () => ({
  safeStorage: { isEncryptionAvailable: () => true, encryptString: (s: string) => Buffer.from(s).reverse(), decryptString: (b: Buffer) => Buffer.from(b).reverse().toString() },
  dialog: {},
  app: {},
  shell: {},
}))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async () => true }))
afterEach(stopAll)

function service() {
  const root = testDir('ssh-service-')
  const news: SshEventArgs[] = []
  const ssh = new SshService(root, () => undefined, (...e) => void news.push(e as SshEventArgs))
  onStop(() => ssh.stop())
  const add = (s: Partial<SshSessionInput>) => ssh.saveSession({ id: '', host: '127.0.0.1', port: 22, user: 'u', ...s } as SshSessionInput)
  return { ssh, add, news, file: () => readFileSync(join(root, 'ssh-sessions.json'), 'utf8') }
}

describe('sessions that go through one another', () => {
  it('a circle is not saved', () => {
    const { ssh, add } = service()
    const a = add({ name: 'A' })
    const b = add({ name: 'B', via: a.id })
    expect(() => ssh.saveSession({ ...a, via: b.id })).toThrow('по кругу: A → B → A')
    expect(() => ssh.saveSession({ ...a, via: a.id })).toThrow('по кругу')
    expect(() => add({ via: 'gone' })).toThrow('больше нет')
    expect(ssh.sessions().find((s) => s.id === a.id)?.via).toBe('')
  })
  it('one others go through: not deleted; its address changed only when agreed; its name — freely', () => {
    const { ssh, add } = service()
    const a = add({ name: 'A' })
    const b = add({ name: 'B', via: a.id })
    expect(() => ssh.deleteSession(a.id)).toThrow(`${SSH_OTHERS_VIA}: «B»`)
    expect(() => ssh.saveSession({ ...a, host: 'other' })).toThrow(SSH_OTHERS_VIA)
    expect(ssh.saveSession({ ...a, name: 'A2' }).name).toBe('A2')
    expect(ssh.saveSession({ ...a, host: 'other' }, true).host).toBe('other')
    ssh.deleteSession(b.id)
    ssh.deleteSession(a.id)
    expect(ssh.sessions()).toEqual([])
  })
})

describe('a connection of the window', () => {
  it('a password asked for is answered, not thrown; the forwards marked so go on with the connection; quitting frees the port and keeps the end', async () => {
    const srv = await sshServer()
    const { ssh, add, news, file } = service()
    const [auto, byHand, toPort] = [await freePort(), await freePort(), await echo('there')]
    const forward = { dir: 'local' as const, bind: '', toHost: '', toPort }
    const s = add({ port: srv.port, forwards: [{ ...forward, id: 'a', port: auto, auto: true }, { ...forward, id: 'm', port: byHand, auto: false }] })
    expect(await ssh.connect(s.id)).toMatchObject({ sessionId: s.id, kind: 'password' })
    expect(ssh.sessions()[0].lastUse).toBeUndefined()
    expect(await ssh.connect(s.id, given(PASSWORD, true, s.id))).toBeUndefined()
    await vi.waitFor(() => expect(ssh.forwards()).toMatchObject([{ id: 'a', state: 'on' }]))
    expect([await talk(auto, 'x'), await talk(byHand, 'x')]).toEqual(['there:x', ''])
    expect(ssh.sessions()[0]).toMatchObject({ active: true, hasPassword: true })
    expect(file()).not.toContain(PASSWORD)
    // a tab, a forward open there: its address stays
    expect(() => ssh.saveSession({ ...s, port: 1 })).toThrow('Сессия открыта')
    await ssh.setForward(s.id, 'm', true)
    expect(await talk(byHand, 'x')).toBe('there:x')
    ssh.stop()
    await vi.waitFor(async () => expect(await talk(auto, 'x')).toBe(''))
    expect(JSON.parse(file()).sessions[0].lastUse).toEqual({ from: expect.any(Number), to: expect.any(Number) })
    expect(news.some(([type]) => type === 'forwards')).toBe(true)
  })
  it('the connection lost: the window is told, the forwards are shown stopped', async () => {
    const srv = await sshServer()
    const { ssh, add, news } = service()
    const s = add({ port: srv.port, forwards: [{ id: 'a', dir: 'local', bind: '', port: await freePort(), toHost: '', toPort: 1, auto: true }] })
    await ssh.connect(s.id, given(PASSWORD, false, s.id))
    await vi.waitFor(() => expect(ssh.forwards()).toMatchObject([{ state: 'on' }]))
    srv.cut()
    await vi.waitFor(() => expect(ssh.forwards()).toMatchObject([{ state: 'failed', error: 'остановлен: соединение закрыто' }]))
    expect(news).toContainEqual(['closed', { id: s.id, reason: 'соединение закрыто' }])
    expect(ssh.sessions()[0]).toMatchObject({ active: false, lastUse: { to: expect.any(Number) } })
  })
})
