import { clipboard, net, shell } from 'electron'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { IMAGE_REL } from '../../shared/vault'
import { dataUrlBytes, imageType, mediaOf, type MediaKind } from '../../shared/mediaSniff'
import type { VaultFiles } from './vaultFiles'

/** A voice recording of a note: vault/.audio/<file>.webm. */
export const AUDIO_REL = /^\.audio\/[\w.-]+\.webm$/
const MAX_IMAGE = 30 * 1024 * 1024
/** How long a medium taken by its address may load. */
const FETCH_MS = 20_000

/** A dated, unique name under a media folder: `.audio/2026-10-19-1a2b3c4d.webm`. */
const mediaName = (folder: string, ext: string) => `${folder}/${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}.${ext}`

/**
 * The notes' media: voice recordings (vault/.audio) and pictures of the notes and the boards (vault/.images).
 * A file is deleted only when no note / board has it any more (`usedBy`); an undo puts it back.
 */
export class VaultMedia {
  constructor(
    private files: VaultFiles,
    /** Some note or board has this text. */
    private usedBy: (needle: string) => boolean,
    /** A media file written (new, or put back): whoever waits for it shows it. */
    private onWritten: (rel: string) => void = () => undefined,
  ) {}

  private writeNew(rel: string, bytes: Uint8Array): void {
    const file = this.files.abs(rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    this.onWritten(rel)
  }
  private checked(rel: string, valid: RegExp): string {
    if (!valid.test(rel)) throw new Error('Недопустимый путь')
    return this.files.abs(rel)
  }
  /** Deletes a file — unless something still has `needle`. Returns whether it was deleted. */
  private deleteUnused(file: string, needle: string): boolean {
    if (!existsSync(file)) return false
    if (this.usedBy(needle)) return false
    rmSync(file, { force: true })
    return true
  }
  /**
   * The recordings and pictures of notes put into the recycle bin follow them there (the notes may be taken back) —
   * those no other note or board has. One the bin refuses stays where it is.
   */
  async trashUnused(audios: Iterable<string>, images: Iterable<string>): Promise<void> {
    const media = [...[...audios].map((rel) => ({ rel, valid: AUDIO_REL, needle: `![[${rel}]]` })), ...[...images].map((rel) => ({ rel, valid: IMAGE_REL, needle: rel }))]
    for (const { rel, valid, needle } of media) {
      try {
        const file = this.checked(rel, valid)
        if (existsSync(file) && !this.usedBy(needle)) await shell.trashItem(file)
      } catch (e) {
        console.warn(`[vault] ${rel} is not in the recycle bin:`, e instanceof Error ? e.message : e)
      }
    }
  }
  /** Puts a file back (an undo brought it back after it was deleted); one already there stays. */
  private restore(file: string, bytes: Uint8Array): void {
    if (existsSync(file)) return
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    this.onWritten(this.files.rel(file))
  }

  // ---------- audio ----------
  saveAudio(bytes: Uint8Array): string {
    const rel = mediaName('.audio', 'webm')
    this.writeNew(rel, bytes)
    return rel
  }
  readAudio(rel: string): Uint8Array {
    return readFileSync(this.checked(rel, AUDIO_REL))
  }
  /** Deletes a recording from the disk — unless some note still embeds it. Returns whether it was deleted. */
  deleteAudio(rel: string): boolean {
    return this.deleteUnused(this.checked(rel, AUDIO_REL), `![[${rel}]]`)
  }
  /** Puts a recording back (an undo brought its line back after it was deleted). */
  restoreAudio(rel: string, bytes: Uint8Array): void {
    this.restore(this.checked(rel, AUDIO_REL), bytes)
  }

  // ---------- pictures ----------
  /** A picture's bytes → vault/.images (its type by the bytes, not by a name). */
  saveImage(bytes: Uint8Array): string {
    if (bytes.byteLength > MAX_IMAGE) throw new Error(`Изображение больше ${MAX_IMAGE / 1024 / 1024} МБ`)
    const ext = imageType(bytes)
    if (!ext) throw new Error('Это не изображение (поддерживаются PNG, JPEG, GIF, WebP, BMP)')
    const rel = mediaName('.images', ext)
    this.writeNew(rel, bytes)
    return rel
  }
  readImage(rel: string): Uint8Array {
    return readFileSync(this.checked(rel, IMAGE_REL))
  }
  /** Deletes a picture from the disk — unless some note or board still has it. Returns whether it was deleted. */
  deleteImage(rel: string): boolean {
    return this.deleteUnused(this.checked(rel, IMAGE_REL), rel)
  }
  /** Puts a picture back (an undo brought it back after it was deleted). */
  restoreImage(rel: string, bytes: Uint8Array): void {
    this.restore(this.checked(rel, IMAGE_REL), bytes)
  }
  /**
   * The picture on the clipboard: its signature ('' — none) and, when asked, saved to the vault.
   * (The signature tells a picture copied after the board's own Ctrl+C from the one that was there before.)
   */
  async clipImage(save: boolean): Promise<{ sig: string; rel?: string }> {
    if (!(await clipboard.has('image/png'))) return { sig: '' }
    const item = (await clipboard.read()).find((i) => i.types.includes('image/png'))
    const blob = item ? await item.getType('image/png').catch(() => undefined) : undefined
    if (!(blob instanceof Blob)) return { sig: '' }
    const bytes = new Uint8Array(await blob.arrayBuffer())
    if (!bytes.byteLength) return { sig: '' }
    const sig = createHash('sha1').update(bytes).digest('hex').slice(0, 16)
    return save ? { sig, rel: this.saveImage(bytes) } : { sig }
  }
  /** A picture dragged from a web page (its address): downloaded into the vault. */
  async fetchImage(url: string): Promise<string> {
    return this.saveImage(await this.fetchBytes(url))
  }

  // ---------- any medium (what the bytes are decides where it goes) ----------
  /** Each kind's keeping. */
  private readonly saveBy: Record<MediaKind, (bytes: Uint8Array) => string> = {
    image: (b) => this.saveImage(b),
    audio: (b) => this.saveAudio(b),
  }
  /** A picture or a recording kept in the vault (.images / .audio — by its bytes); its vault path. */
  saveMedia(bytes: Uint8Array): string {
    const m = mediaOf(bytes)
    if (!m) throw new Error('Это не изображение и не запись WebM (поддерживаются PNG, JPEG, GIF, WebP, BMP, WebM)')
    return this.saveBy[m.kind](bytes)
  }
  /** A medium by its address (http(s) or data:) downloaded into the vault. */
  async fetchMedia(url: string): Promise<string> {
    return this.saveMedia(await this.fetchBytes(url))
  }

  /** The bytes at an address: a `data:` one read, an http(s) one downloaded (size and time held). */
  private async fetchBytes(url: string): Promise<Uint8Array> {
    if (url.startsWith('data:')) {
      const b = dataUrlBytes(url)
      if (!b) throw new Error('Не удалось прочитать данные адреса data:')
      return b
    }
    if (!/^https?:\/\//i.test(url)) throw new Error('Можно взять файл только по ссылке http(s) или data:')
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), FETCH_MS)
    try {
      const r = await net.fetch(url, { signal: ctl.signal })
      if (!r.ok) throw new Error(`Сайт ответил ${r.status}`)
      const len = Number(r.headers.get('content-length') ?? 0)
      if (len > MAX_IMAGE) throw new Error(`Файл больше ${MAX_IMAGE / 1024 / 1024} МБ`)
      return new Uint8Array(await r.arrayBuffer())
    } catch (e) {
      throw new Error(ctl.signal.aborted ? `Файл не загрузился за ${FETCH_MS / 1000} секунд` : e instanceof Error ? e.message : String(e))
    } finally {
      clearTimeout(t)
    }
  }
}
