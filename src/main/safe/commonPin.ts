import { readJsonOrThrow, writeJsonAtomic } from '../fsAtomic'
import { closeSlot, keyId, newKey, openSlot, type PinSlot } from './safeCrypto'
import type { SafeKeys } from './safeKeys'

/** The safe's key under its PIN: the documents that take the safe's PIN are closed with this key. */
interface PinnedSafe {
  /** The computer's key its slot is closed with. */
  computer: string
  slot: PinSlot
  /** When its PIN was set (of two copies — the later one). */
  at: number
}
interface PinsFile {
  /** The safe whose PIN new documents take. */
  primary?: string
  /** This computer's, and those come with key files. */
  safes: Record<string, PinnedSafe>
}
const aboutSlot = (id: string) => `safe:${id}`
const isPinned = (v: unknown): v is PinnedSafe => {
  const p = v as Partial<PinnedSafe> | undefined
  return typeof p?.computer === 'string' && typeof p.slot?.salt === 'string' && typeof p.slot.key === 'string' && typeof p.at === 'number'
}

/** The safe's own PIN: changed, it closes the same key anew — every document under it opens by the new one. */
export class CommonPin {
  constructor(
    private readonly file: string,
    private readonly keys: SafeKeys,
    private readonly now: () => number,
  ) {}

  private read(): PinsFile {
    const f = readJsonOrThrow<PinsFile>(this.file)
    return { primary: f?.primary, safes: f?.safes && typeof f.safes === 'object' ? f.safes : {} }
  }
  /** This safe can be opened here by its PIN (its record and its computer's key are here). */
  has(id: string): boolean {
    const s = this.read().safes[id]
    return !!s && !!this.keys.get(s.computer)
  }
  /** The safe new documents go under; none — it has no PIN yet. */
  primary(): string | undefined {
    const { primary } = this.read()
    return primary && this.has(primary) ? primary : undefined
  }
  /** A safe's key by its PIN (not this PIN — undefined). */
  open(id: string, pin: string): Buffer | undefined {
    const s = this.read().safes[id]
    const computer = s && this.keys.get(s.computer)
    if (!computer) throw new Error('Загрузите файл-ключ в Настройках → Сейф')
    return openSlot(computer, pin, s.slot, aboutSlot(id))
  }
  private put(key: Buffer, pin: string): string {
    const id = keyId(key)
    const computer = this.keys.primary()
    const f = this.read()
    writeJsonAtomic(this.file, { primary: id, safes: { ...f.safes, [id]: { computer: computer.id, slot: closeSlot(computer.key, pin, key, aboutSlot(id)), at: this.now() } } } satisfies PinsFile)
    return id
  }
  /** A safe of a new key under this PIN: the new documents' one (the one before stays for its documents). */
  make(pin: string): { id: string; key: Buffer } {
    const key = newKey()
    return { id: this.put(key, pin), key }
  }
  change(key: Buffer, pin: string): void {
    this.put(key, pin)
  }

  // ---------- the key file ----------
  exportAll(): Record<string, unknown> {
    return { ...this.read() }
  }
  /** Taken from a key file: what is not here, or was set later there; its safe is this one's when there is none here. */
  importAll(from: Record<string, unknown>): void {
    const f = this.read()
    const theirs = Object.entries((from.safes as Record<string, unknown> | undefined) ?? {})
    for (const [id, s] of theirs) if (isPinned(s) && !(f.safes[id]?.at >= s.at)) f.safes[id] = s
    const primary = this.primary() ?? (typeof from.primary === 'string' && f.safes[from.primary] ? from.primary : f.primary)
    if (theirs.length) writeJsonAtomic(this.file, { primary, safes: f.safes } satisfies PinsFile)
  }
}
