import { generateKeyPairSync } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import ssh2, { type ParsedKey } from 'ssh2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { needsPassword } from '../../src/shared/ssh/api'
import { testDir } from '../testTemp'
import { connectionsOf, given, newKey, onStop, PASSWORD, sshServer, stopAll, whyFailed } from './sshServer'

/** (only the test's own agent is asked, never one of this PC) */
const agent = vi.hoisted(() => ({ pipes: [] as string[] }))
vi.mock('electron', () => ({ safeStorage: {}, dialog: {}, app: {}, shell: {} }))
vi.mock('../../src/main/ssh/hostKeys', () => ({ checkHostKey: async () => true }))
vi.mock('../../src/main/ssh/sshAgent', async (original) => {
  const real = await original<typeof import('../../src/main/ssh/sshAgent')>()
  return { ...real, agentKeys: () => real.agentKeys(agent.pipes) }
})
afterEach(() => {
  stopAll()
  agent.pipes = []
})

const dir = testDir('ssh-keys-')
let files = 0
function keyFile(text: string): string {
  const path = join(dir, `id_${files++}`)
  writeFileSync(path, text)
  return path
}
const PHRASE = 'open sesame'
const withKey = (port: number, file: string, kept: Record<string, string> = {}) => connectionsOf([{ port, auth: 'key', keyFile: file }], kept)

describe('signing in by a key file', () => {
  it('without a passphrase: the key alone, no password sent or asked for', async () => {
    const k = newKey()
    const srv = await sshServer({ offers: ['publickey', 'password'], knows: k.public })
    await withKey(srv.port, keyFile(k.private), { 's/password': PASSWORD }).c.connect('s')
    expect([new Set(srv.seen.methods), srv.seen.passwords]).toEqual([new Set(['publickey']), []])
  })
  it('a PEM key (RSA), as older tools make them', async () => {
    const pem = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } }).privateKey
    const pub = (ssh2.utils.parseKey(pem) as ParsedKey).getPublicSSH().toString('base64')
    const srv = await sshServer({ offers: ['publickey'], knows: `ssh-rsa ${pub}` })
    await withKey(srv.port, keyFile(pem)).c.connect('s')
    expect(srv.seen.connections).toBe(1)
  })
  it('with a passphrase: asked for, a wrong one told so, the right one kept only when asked to', async () => {
    const k = newKey(PHRASE)
    const srv = await sshServer({ offers: ['publickey'], knows: k.public })
    const { c, kept } = withKey(srv.port, keyFile(k.private))
    const none = await whyFailed(c.connect('s'))
    expect([needsPassword(none), none.includes('защищён парольной фразой')]).toEqual([true, true])
    const wrong = await whyFailed(c.connect('s', given('nope', true, 's', 'passphrase')))
    expect([needsPassword(wrong), wrong.includes('не подошла'), wrong.includes('nope')]).toEqual([true, true, false])
    expect([srv.seen.connections, kept]).toEqual([0, {}])
    await c.connect('s', given(PHRASE, true, 's', 'passphrase'))
    expect(kept).toEqual({ 's/passphrase': PHRASE })
  })
  it('a server that wants the password after the key: asked for, or the kept one', async () => {
    const k = newKey()
    const file = keyFile(k.private)
    const srv = await sshServer({ offers: ['publickey'], knows: k.public, both: true })
    const a = withKey(srv.port, file)
    const why = await whyFailed(a.c.connect('s'))
    expect([needsPassword(why), why.includes('просит ещё и пароль')]).toEqual([true, true])
    await a.c.connect('s', given(PASSWORD))
    await withKey(srv.port, file, { 's/password': PASSWORD }).c.connect('s')
    expect(srv.seen.passwords).toEqual([PASSWORD, PASSWORD])
  })
  it('a key the server does not know: said so, the password not sent instead', async () => {
    const srv = await sshServer({ offers: ['publickey', 'password'], knows: newKey().public })
    const why = await whyFailed(withKey(srv.port, keyFile(newKey().private), { 's/password': PASSWORD }).c.connect('s'))
    expect([why.includes('не принял ключ'), needsPassword(why), srv.seen.passwords]).toEqual([true, false, []])
  })
  it('a server that takes neither: said so, nothing is sent', async () => {
    const srv = await sshServer({ offers: ['hostbased'] })
    expect(await whyFailed(withKey(srv.port, keyFile(newKey().private), { 's/password': PASSWORD }).c.connect('s'))).toContain('не принимает вход по ключу')
    expect(srv.seen.passwords).toEqual([])
  })
  it('a file that is no such key: why, before anything is sent, and nothing of the file in the words', async () => {
    const srv = await sshServer({ offers: ['publickey'] })
    const SECRET = 'c2VjcmV0'
    const cases: Array<[string, string]> = [
      [join(dir, 'absent'), 'файла нет'],
      ['id_rsa', 'нужен полный путь'],
      [keyFile(newKey().public), 'это открытый ключ'],
      [keyFile(`PuTTY-User-Key-File-3: ssh-ed25519\nEncryption: none\n${SECRET}`), 'формате OpenSSH'],
      [keyFile(`just text ${SECRET}`), 'формат не поддержан'],
    ]
    for (const [file, expected] of cases) {
      const why = await whyFailed(withKey(srv.port, file).c.connect('s'))
      expect(why).toContain(expected)
      expect([why.includes(SECRET), needsPassword(why)]).toEqual([false, false])
    }
    expect(srv.seen.connections).toBe(0)
  })
})

/** An SSH agent of the test's own, holding these keys; the ones it signed with. */
async function agentWith(keys: string[]) {
  const pipe = `\\\\.\\pipe\\qa-test-agent-${process.pid}-${files++}`
  const held = keys.map((k) => ssh2.utils.parseKey(k) as ParsedKey)
  const signed: number[] = []
  const srv = createServer((socket) => {
    const p = new ssh2.AgentProtocol(false)
    p.on('identities', (req) => p.getIdentitiesReply(req, held))
    p.on('sign', (req, pub: ParsedKey, data) => {
      const i = held.findIndex((k) => k.getPublicSSH().equals(pub.getPublicSSH()))
      signed.push(i)
      p.signReply(req, held[i].sign(data) as Buffer)
    })
    p.on('error', () => undefined)
    socket.on('error', () => undefined)
    socket.pipe(p).pipe(socket)
  })
  await new Promise<void>((ok) => srv.listen(pipe, ok))
  onStop(() => srv.close())
  agent.pipes = [pipe]
  return signed
}
describe('signing in by an agent\'s keys', () => {
  it('the key the server knows, among others', async () => {
    const [a, b] = [newKey(), newKey()]
    const signed = await agentWith([a.private, b.private])
    const srv = await sshServer({ offers: ['publickey', 'password'], knows: b.public })
    await connectionsOf([{ port: srv.port, auth: 'agent' }]).c.connect('s')
    expect([signed, srv.seen.passwords]).toEqual([[1], []])
  })
  it('the password too, when the server wants it after the key', async () => {
    const k = newKey()
    await agentWith([k.private, newKey().private])
    const srv = await sshServer({ offers: ['publickey'], knows: k.public, both: true })
    await connectionsOf([{ port: srv.port, auth: 'agent' }], { 's/password': PASSWORD }).c.connect('s')
    expect(srv.seen.passwords).toEqual([PASSWORD])
  })
  it('no key fits, none held, no agent: each said so', async () => {
    const srv = await sshServer({ offers: ['publickey'], knows: newKey().public })
    const why = () => whyFailed(connectionsOf([{ port: srv.port, auth: 'agent' }]).c.connect('s'))
    await agentWith([newKey().private])
    expect(await why()).toContain('ни один ключ агента')
    await agentWith([])
    expect(await why()).toContain('нет ключей')
    agent.pipes = []
    expect(await why()).toContain('Агент SSH не запущен')
  })
})
