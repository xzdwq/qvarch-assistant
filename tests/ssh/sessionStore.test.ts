import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { SshSessionStore } from '../../src/main/ssh/sessionStore'
import { testDir } from '../testTemp'

/** Windows' encryption, told apart from the plain text. */
const seal = (s: string) => `sealed:${Buffer.from(s).toString('hex')}`
vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(seal(s)),
    decryptString: (b: Buffer) => Buffer.from(b.toString().slice(7), 'hex').toString(),
  },
}))

const OLD = { id: 'a', name: 'A', folder: '', host: 'h', port: 22, user: 'u', startDir: '', followCwd: true, secret: Buffer.from(seal('pw')).toString('base64') }
function storeWith(sessions: object[]) {
  const dir = testDir('ssh-store-')
  const file = join(dir, 'ssh-sessions.json')
  writeFileSync(file, JSON.stringify({ sessions }))
  return { store: new SshSessionStore(dir), again: () => new SshSessionStore(dir), text: () => readFileSync(file, 'utf8') }
}

describe('the saved sessions\' file', () => {
  it('one of an older version: by its password, straight, no forwards, never used', () => {
    const { store } = storeWith([OLD])
    expect(store.get('a')).toEqual({ id: 'a', name: 'A', folder: '', host: 'h', port: 22, user: 'u', startDir: '', followCwd: true, auth: 'password', keyFile: '', via: '', forwards: [], hasPassword: true, hasPassphrase: false })
    expect(store.secret('a', 'password')).toBe('pw')
  })
  it('an edit keeps the time and the secrets; a removed session takes them with it', () => {
    const { store, again, text } = storeWith([OLD])
    store.keepLastUse('a', { from: 1, to: 2 })
    store.save({ ...store.get('a')!, name: 'B' })
    expect(again().get('a')).toMatchObject({ name: 'B', lastUse: { from: 1, to: 2 }, hasPassword: true })
    store.remove('a')
    expect(JSON.parse(text())).toEqual({ sessions: [] })
  })
  it('a new session starts without a time, even when sent with one', () => {
    const { store } = storeWith([])
    const sent = { ...storeWith([{ ...OLD, lastUse: { from: 1 } }]).store.get('a')!, id: '' }
    expect(store.save(sent).lastUse).toBeUndefined()
  })
  it('a key\'s passphrase: encrypted as the password is, and gone with another key file', () => {
    const { store, text } = storeWith([OLD])
    const s = store.save({ ...store.get('a')!, auth: 'key', keyFile: 'C:/k/id', passphrase: 'phrase' })
    expect([s.hasPassphrase, store.secret('a', 'passphrase'), text().includes('phrase"')]).toEqual([true, 'phrase', false])
    expect(store.save({ ...s, name: 'x' }).hasPassphrase).toBe(true)
    expect(store.save({ ...s, keyFile: 'C:/k/other' })).toMatchObject({ hasPassphrase: false, hasPassword: true })
  })
})
