import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import type { ParsedKey } from 'ssh2'

/** No private key is larger: another file was chosen. */
const KEY_MAX = 256 * 1024

/** The key's file is encrypted: its passphrase is not given, or does not fit. */
export class KeyLocked extends Error {
  constructor(readonly wrong: boolean) {
    super(wrong ? 'фраза ключа не подошла' : 'ключ защищён фразой')
  }
}

const READ_ERRORS: Record<string, string> = { ENOENT: 'файла нет', EACCES: 'нет доступа к файлу', EPERM: 'нет доступа к файлу', EISDIR: 'это папка' }
/** ~ — the user's folder, as in OpenSSH's own settings. */
const fullPath = (path: string) => (/^~[\\/]/.test(path) ? join(homedir(), path.slice(2)) : path)

/**
 * A private key read from its file for a sign-in. What is wrong with it is told in the app's own words: the parser's
 * ones, and nothing of the file, go no further. ssh2 reads OpenSSH's own format and PEM; of PuTTY's — only the old
 * version 2 with RSA / DSA.
 */
export async function openKeyFile(path0: string, passphrase?: string): Promise<ParsedKey> {
  const { utils } = await import('ssh2')
  const path = fullPath(path0)
  if (!isAbsolute(path)) throw new Error(`Файл ключа: нужен полный путь («${path0}»)`)
  let data: Buffer
  try {
    if ((await stat(path)).size > KEY_MAX) throw new Error('это не файл ключа')
    data = await readFile(path)
  } catch (e) {
    const err = e as NodeJS.ErrnoException
    throw new Error(`Файл ключа «${path}»: ${err.code ? (READ_ERRORS[err.code] ?? 'не читается') : err.message}`)
  }
  const what = `Файл ключа «${basename(path)}»`
  const notSupported = () =>
    data.subarray(0, 64).toString('latin1').startsWith('PuTTY-User-Key-File')
      ? new Error(`${what}: этот .ppk не поддержан — в PuTTYgen сохраните его в формате OpenSSH (Conversions → Export OpenSSH key)`)
      : new Error(`${what}: формат не поддержан — нужен закрытый ключ OpenSSH или PEM`)
  const plain = utils.parseKey(data)
  const locked = plain instanceof Error && /no passphrase given/.test(plain.message)
  if (locked && !passphrase) throw new KeyLocked(false)
  const key = locked ? utils.parseKey(data, passphrase) : plain
  if (key instanceof Error) {
    // (decrypted, but a kind of key it does not know; any other failure — the bytes made no sense: a wrong passphrase)
    if (locked && !/ (type|OID): /.test(key.message)) throw new KeyLocked(true)
    throw notSupported()
  }
  // (one key a file; a list by the typings)
  const one: ParsedKey = Array.isArray(key) ? key[0] : key
  if (!one) throw notSupported()
  if (!one.isPrivateKey()) throw new Error(`${what}: это открытый ключ — выберите закрытый (файл без .pub)`)
  return one
}
