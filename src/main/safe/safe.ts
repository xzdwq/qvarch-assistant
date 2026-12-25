import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { cleanSafeTitle, isPin, isSafePinUsed, pinError, SAFE_PINS, type SafeDoc, type SafePinChoice, type SafePinKind, type SafeState } from '../../shared/safe/safe'
import { safeImageOf } from '../../shared/safe/safePath'
import { readJsonFile, readJsonOrThrow, writeJsonAtomic } from '../fsAtomic'
import { CommonPin } from './commonPin'
import { closeSlot, newKey, openSlot, seal, unseal, type PinSlot } from './safeCrypto'
import { SafeFiles } from './safeFiles'
import { SafeKeys, type KeyWrap } from './safeKeys'
import { SafeTries } from './safeTries'

const EXT = '.qsafe'
const NEEDS_KEY = 'Документ зашифрован на другом компьютере: загрузите файл-ключ в Настройках → Сейф'
/** What opens a document: a PIN of its own closes its key, or the safe's key does (which the safe's PIN opens). */
interface PinPart {
  codes?: { pin: PinSlot }
  common?: { safe: string; key: string }
}
/** A document on the disk: nothing readable but its dates. */
interface SafeFile extends PinPart {
  v: 1
  id: string
  /** The computer's key it is closed with. */
  computer: string
  ctime: number
  mtime: number
  /** Its name, closed with the computer's key (listed without the PIN). */
  title: string
  /** Its text, closed with its own key. */
  body: string
}
const aboutPin = (id: string) => `pin:${id}`
const aboutCommon = (id: string) => `common:${id}`

/**
 * «Сейф»: the documents under a PIN, a flat list in data/safe — outside the notebook's folder on purpose. The keys of
 * the opened ones are only in this process's memory, until they are locked.
 */
export class Safe {
  private readonly dir: string
  private readonly keys: SafeKeys
  private readonly common: CommonPin
  private readonly tries: SafeTries
  private readonly files: SafeFiles
  private readonly opened = new Map<string, Buffer>()

  constructor(
    root: string,
    wrap: KeyWrap,
    private readonly trash: (file: string) => Promise<void>,
    private readonly now: () => number = Date.now,
  ) {
    this.dir = join(root, 'safe')
    mkdirSync(this.dir, { recursive: true })
    this.keys = new SafeKeys(join(this.dir, 'keys.json'), wrap)
    this.common = new CommonPin(join(this.dir, 'pin.json'), this.keys, now)
    this.tries = new SafeTries(join(this.dir, 'tries.json'), now)
    this.files = new SafeFiles(this.dir)
  }

  // ---------- the files ----------
  private fileOf(id: string): string {
    if (!/^[\w-]+$/.test(id)) throw new Error('Недопустимый документ')
    return join(this.dir, id + EXT)
  }
  private read(id: string): SafeFile {
    const f = readJsonOrThrow<SafeFile>(this.fileOf(id))
    if (!f) throw new Error('Документа нет в сейфе')
    return f
  }
  private write(f: SafeFile): void {
    writeJsonAtomic(this.fileOf(f.id), f)
  }
  private computerKey(f: SafeFile): Buffer {
    const key = this.keys.get(f.computer)
    if (!key) throw new Error(NEEDS_KEY)
    return key
  }
  private entry(f: SafeFile): SafeDoc {
    const key = this.keys.get(f.computer)
    const title = key && unseal(key, f.title, `title:${f.id}`)?.toString('utf8')
    const pin = !f.common ? 'own' : f.common.safe === this.common.primary() ? 'common' : 'other'
    const opens = key && (!f.common || this.common.has(f.common.safe))
    return { id: f.id, title: title ?? 'Нужен файл-ключ', ctime: f.ctime, mtime: f.mtime, pin, ...(opens ? {} : { noKey: true }) }
  }

  private docs(): SafeDoc[] {
    const names = readdirSync(this.dir).filter((n) => n.endsWith(EXT))
    const docs = names.flatMap((n) => {
      const f = readJsonFile<SafeFile>(join(this.dir, n))
      return f ? [this.entry(f)] : []
    })
    return docs.sort((a, b) => a.title.localeCompare(b.title, 'ru', { numeric: true }))
  }
  list(): SafeState {
    return { docs: this.docs(), hasPin: !!this.common.primary() }
  }

  /** A new empty document, opened at once. */
  create(title: string, pin: SafePinChoice): SafeDoc {
    const id = randomUUID()
    const computer = this.keys.primary()
    const docKey = newKey()
    const at = this.now()
    const f: SafeFile = {
      v: 1,
      id,
      computer: computer.id,
      ctime: at,
      mtime: at,
      title: seal(computer.key, cleanSafeTitle(title), `title:${id}`),
      ...this.closeWith(pin, id, docKey, computer.key),
      body: seal(docKey, '', `body:${id}`),
    }
    this.write(f)
    this.opened.set(id, docKey)
    return this.entry(f)
  }

  // ---------- PINs ----------
  /** How each kind of PIN closes a document's key. */
  private readonly closers: Record<SafePinKind, (pin: string, id: string, docKey: Buffer, computer: Buffer) => PinPart> = {
    own: (pin, id, docKey, computer) => ({ codes: { pin: closeSlot(computer, pin, docKey, aboutPin(id)) } }),
    common: (pin, id, docKey) => {
      const safe = this.commonByPin(pin)
      return { common: { safe: safe.id, key: seal(safe.key, docKey, aboutCommon(id)) } }
    },
  }
  private closeWith(choice: SafePinChoice, id: string, docKey: Buffer, computer: Buffer): PinPart {
    if (!SAFE_PINS.includes(choice?.kind)) throw new Error('Неизвестный вид ПИН')
    checkPin(choice.pin)
    return this.closers[choice.kind](choice.pin, id, docKey, computer)
  }
  /** The safe by its PIN; it has none yet — it gets this one. */
  private commonByPin(pin: string): { id: string; key: Buffer } {
    const id = this.common.primary()
    return id ? { id, key: this.openCommon(id, pin) } : this.common.make(pin)
  }
  /** (one count of wrong tries for all the documents under it) */
  private openCommon(safe: string, pin: string): Buffer {
    if (!this.common.has(safe)) throw new Error(NEEDS_KEY)
    return this.tries.open(`safe:${safe}`, () => this.common.open(safe, pin))
  }
  private docKeyOf(f: SafeFile, pin: string): Buffer {
    const computer = this.computerKey(f)
    if (f.common) {
      const key = unseal(this.openCommon(f.common.safe, pin), f.common.key, aboutCommon(f.id))
      if (!key) throw new Error('Файл документа повреждён')
      return key
    }
    const slot = f.codes?.pin
    if (!slot) throw new Error('Файл документа повреждён')
    return this.tries.open(f.id, () => openSlot(computer, pin, slot, aboutPin(f.id)))
  }
  /** An opened document's PIN: its own anew, or the safe's. */
  setPin(id: string, pin: SafePinChoice): void {
    const docKey = this.keyOfOpened(id)
    const { codes: _own, common: _common, ...f } = this.read(id)
    this.write({ ...f, ...this.closeWith(pin, id, docKey, this.computerKey(f)) })
  }
  /** The safe's PIN set or changed: every document under it opens by the new one. The current one is asked for while there are such. */
  setCommonPin(pin: string, current?: string): void {
    checkPin(pin)
    const id = this.common.primary()
    if (id && isSafePinUsed(this.docs())) this.common.change(this.openCommon(id, checkPin(current)), pin)
    else this.common.make(pin)
  }

  // ---------- opened and locked ----------
  /** Opened by its PIN: its text. */
  open(id: string, pin: string): string {
    const f = this.read(id)
    const docKey = this.docKeyOf(f, checkPin(pin))
    const text = unseal(docKey, f.body, `body:${id}`)?.toString('utf8')
    if (text === undefined) throw new Error('Файл документа повреждён')
    this.opened.set(id, docKey)
    // (a document of the version with a spare code: it has that no more)
    if (f.codes && Object.keys(f.codes).length > 1) this.write({ ...f, codes: { pin: f.codes.pin } })
    this.files.sweep(id, text)
    return text
  }
  private keyOfOpened(id: string): Buffer {
    const key = this.opened.get(id)
    if (!key) throw new Error('Документ заблокирован')
    return key
  }
  save(id: string, text: string): SafeDoc {
    const docKey = this.keyOfOpened(id)
    const f = { ...this.read(id), mtime: this.now(), body: seal(docKey, text, `body:${id}`) }
    this.write(f)
    return this.entry(f)
  }
  /** Locked: its key forgotten (none given — every document). */
  lock(id?: string): void {
    for (const [k, key] of [...this.opened]) {
      if (id !== undefined && k !== id) continue
      key.fill(0)
      this.opened.delete(k)
    }
  }

  // ---------- its pictures, its blocks' results ----------
  saveImage(id: string, bytes: Uint8Array): string {
    return this.files.saveImage(id, this.keyOfOpened(id), bytes)
  }
  readImage(rel: string): Uint8Array {
    const pic = safeImageOf(rel)
    if (!pic) throw new Error('Недопустимый путь')
    return this.files.readImage(pic.id, this.keyOfOpened(pic.id), pic.file)
  }
  loadRuns(id: string): string | undefined {
    return this.files.loadRuns(id, this.keyOfOpened(id))
  }
  saveRuns(id: string, json: string): void {
    this.files.saveRuns(id, this.keyOfOpened(id), json)
  }

  // ---------- renamed, deleted ----------
  rename(id: string, title: string): SafeDoc {
    const f = this.read(id)
    const next = { ...f, title: seal(this.computerKey(f), cleanSafeTitle(title), `title:${id}`) }
    this.write(next)
    return this.entry(next)
  }
  /** To the recycle bin with its files, as encrypted as it was. */
  async remove(id: string): Promise<void> {
    await this.trash(this.fileOf(id))
    this.lock(id)
    if (existsSync(this.files.folder(id))) await this.trash(this.files.folder(id))
  }

  // ---------- the key file ----------
  exportKey(): string {
    return this.keys.exportText(this.common.exportAll())
  }
  importKey(text: string): number {
    const { count, more } = this.keys.importText(text)
    this.common.importAll(more)
    return count
  }
}
/** The PIN if it is one (else — an error). */
function checkPin(pin: string | undefined): string {
  const bad = pinError(pin ?? '')
  if (bad || !isPin(pin)) throw new Error(bad)
  return pin
}
