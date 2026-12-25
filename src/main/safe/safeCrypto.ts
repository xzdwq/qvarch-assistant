import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync } from 'node:crypto'

/**
 * The safe's encryption: AES-256-GCM (what was changed or taken from another place does not open). A random key — a
 * document's, the safe's — is kept in a slot closed with a key made of the PIN AND the computer's key: four digits
 * alone are guessed in seconds, with the computer's 256 bits they are not.
 */
const KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
const SALT_BYTES = 16
/** scrypt: ~32 MB and a tenth of a second for one guess. */
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

export const newKey = (): Buffer => randomBytes(KEY_BYTES)
export const isKey = (k: Buffer): boolean => k.length === KEY_BYTES
/** A key by its short name (kept in what it closes; tells nothing of the key). */
export const keyId = (key: Buffer): string => createHash('sha256').update('qvarch-safe-key-id').update(key).digest('hex').slice(0, 16)

interface Sealed {
  iv: Buffer
  tag: Buffer
  body: Buffer
}
function encrypt(key: Buffer, data: Uint8Array, about: string): Sealed {
  const iv = randomBytes(IV_BYTES)
  const c = createCipheriv('aes-256-gcm', key, iv)
  c.setAAD(Buffer.from(about))
  const body = Buffer.concat([c.update(data), c.final()])
  return { iv, tag: c.getAuthTag(), body }
}
function decrypt(key: Buffer, s: Sealed, about: string): Buffer | undefined {
  try {
    const d = createDecipheriv('aes-256-gcm', key, s.iv, { authTagLength: TAG_BYTES })
    d.setAAD(Buffer.from(about))
    d.setAuthTag(s.tag)
    return Buffer.concat([d.update(s.body), d.final()])
  } catch {
    return undefined
  }
}

/** A text closed with a key; `about` — what it is and whose: it opens only as that. */
export function seal(key: Buffer, data: Buffer | string, about: string): string {
  const s = encrypt(key, typeof data === 'string' ? Buffer.from(data, 'utf8') : data, about)
  return [s.iv, s.tag, s.body].map((b) => b.toString('base64')).join('.')
}
/** What was sealed; another key, another `about`, a changed text — undefined. */
export function unseal(key: Buffer, sealed: string, about: string): Buffer | undefined {
  const [iv, tag, body] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64'))
  return iv && tag && body ? decrypt(key, { iv, tag, body }, about) : undefined
}
/** The same for a file of bytes (a picture, the results of a document's blocks). */
export function sealBytes(key: Buffer, data: Uint8Array, about: string): Buffer {
  const s = encrypt(key, data, about)
  return Buffer.concat([s.iv, s.tag, s.body])
}
export const unsealBytes = (key: Buffer, file: Buffer, about: string): Buffer | undefined =>
  decrypt(key, { iv: file.subarray(0, IV_BYTES), tag: file.subarray(IV_BYTES, IV_BYTES + TAG_BYTES), body: file.subarray(IV_BYTES + TAG_BYTES) }, about)

/** A key closed with a PIN. */
export interface PinSlot {
  salt: string
  key: string
}
const pinKey = (computer: Buffer, pin: string, salt: Buffer): Buffer => scryptSync(createHmac('sha256', computer).update(pin).digest(), salt, KEY_BYTES, SCRYPT)

export function closeSlot(computer: Buffer, pin: string, key: Buffer, about: string): PinSlot {
  const salt = randomBytes(SALT_BYTES)
  return { salt: salt.toString('base64'), key: seal(pinKey(computer, pin, salt), key, about) }
}
/** The key by its PIN; not this PIN — undefined. */
export const openSlot = (computer: Buffer, pin: string, slot: PinSlot, about: string): Buffer | undefined => unseal(pinKey(computer, pin, Buffer.from(slot.salt, 'base64')), slot.key, about)
