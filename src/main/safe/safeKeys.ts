import { readJsonOrThrow, writeJsonAtomic } from '../fsAtomic'
import { isKey, keyId, newKey } from './safeCrypto'

/** How a key is kept on the disk: closed by Windows for this user (safeStorage). */
export interface KeyWrap {
  available(): boolean
  wrap(text: string): string
  /** Throws when it was wrapped by another user or computer. */
  unwrap(wrapped: string): string
}
interface KeysFile {
  /** The key new documents are closed with. */
  primary?: string
  /** key id → the key, wrapped. */
  keys: Record<string, string>
}
/** The key file a person keeps apart (to open the documents on another computer). */
const KEY_FILE_APP = 'qvarch-safe-key'

/** The computer's keys of the safe: its own, and those loaded from key files. One that Windows no longer opens is kept. */
export class SafeKeys {
  private readonly open = new Map<string, Buffer>()

  constructor(
    private readonly file: string,
    private readonly wrap: KeyWrap,
  ) {}

  private read(): KeysFile {
    const f = readJsonOrThrow<KeysFile>(this.file)
    return { primary: f?.primary, keys: f?.keys && typeof f.keys === 'object' ? f.keys : {} }
  }
  /** A key by its id (not here, or not opened by this Windows user — undefined). */
  get(id: string): Buffer | undefined {
    const had = this.open.get(id)
    if (had) return had
    const wrapped = this.read().keys[id]
    if (!wrapped) return undefined
    try {
      const key = Buffer.from(this.wrap.unwrap(wrapped), 'base64')
      if (!isKey(key) || keyId(key) !== id) return undefined
      this.open.set(id, key)
      return key
    } catch {
      return undefined
    }
  }
  private put(key: Buffer, primary: boolean): string {
    if (!this.wrap.available()) throw new Error('Windows не даёт зашифровать ключ — сейф здесь недоступен')
    const f = this.read()
    const id = keyId(key)
    f.keys[id] = this.wrap.wrap(key.toString('base64'))
    if (primary) f.primary = id
    writeJsonAtomic(this.file, f)
    this.open.set(id, key)
    return id
  }
  /** The key for a new document (made with the first one). */
  primary(): { id: string; key: Buffer } {
    const { primary } = this.read()
    const key = primary ? this.get(primary) : undefined
    if (primary && key) return { id: primary, key }
    const made = newKey()
    return { id: this.put(made, true), key: made }
  }
  /** Every key opened here, as a key file's text (`more` — what else goes with them). */
  exportText(more: Record<string, unknown> = {}): string {
    const opened = () => Object.keys(this.read().keys).flatMap((id) => this.get(id) ?? [])
    let keys = opened()
    // (nothing made yet: the key the first document will take)
    if (!keys.length) keys = [this.primary().key]
    return JSON.stringify({ ...more, app: KEY_FILE_APP, v: 1, keys: keys.map((k) => k.toString('base64')) }, null, 2)
  }
  /** The keys of a key file taken in: how many, and what else it has. */
  importText(text: string): { count: number; more: Record<string, unknown> } {
    let keys: Buffer[] = []
    let more: Record<string, unknown> = {}
    try {
      const f = JSON.parse(text) as { app?: string; keys?: unknown[] }
      if (f.app === KEY_FILE_APP && Array.isArray(f.keys)) {
        keys = f.keys.map((k) => Buffer.from(String(k), 'base64'))
        more = { ...f }
      }
    } catch {
      // not JSON — not a key file
    }
    if (!keys.length || !keys.every(isKey)) throw new Error('Это не файл-ключ сейфа')
    for (const k of keys) this.put(k, false)
    return { count: keys.length, more }
  }
}
