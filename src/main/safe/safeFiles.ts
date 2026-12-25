import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pictureExt } from '../../shared/mediaSniff'
import { safeImageOf, safeImageRel } from '../../shared/safe/safePath'
import { imagesOf } from '../../shared/mediaEmbed'
import { writeAtomic } from '../fsAtomic'
import { sealBytes, unsealBytes } from './safeCrypto'

const RUNS = 'runs'
const PICTURE = /^[\w-]+\.\w+$/

/** What a document has beside its text — its pictures, its blocks' results: a folder of its own, each file closed with the document's key. */
export class SafeFiles {
  constructor(private readonly dir: string) {}

  folder(id: string): string {
    return join(this.dir, `${id}.files`)
  }
  private read(id: string, key: Buffer, name: string): Buffer | undefined {
    const file = join(this.folder(id), name)
    if (!existsSync(file)) return undefined
    const data = unsealBytes(key, readFileSync(file), `${name}:${id}`)
    if (!data) throw new Error('Файл документа повреждён')
    return data
  }
  private write(id: string, key: Buffer, name: string, data: Uint8Array): void {
    mkdirSync(this.folder(id), { recursive: true })
    writeAtomic(join(this.folder(id), name), sealBytes(key, data, `${name}:${id}`))
  }

  /** A picture kept; what the text embeds it by. */
  saveImage(id: string, key: Buffer, bytes: Uint8Array): string {
    const name = `${randomBytes(6).toString('hex')}.${pictureExt(bytes)}`
    this.write(id, key, name, bytes)
    return safeImageRel(id, name)
  }
  readImage(id: string, key: Buffer, name: string): Uint8Array {
    const data = PICTURE.test(name) ? this.read(id, key, name) : undefined
    if (!data) throw new Error('Изображения нет в документе')
    return data
  }
  loadRuns(id: string, key: Buffer): string | undefined {
    return this.read(id, key, RUNS)?.toString('utf8')
  }
  saveRuns(id: string, key: Buffer, json: string): void {
    this.write(id, key, RUNS, Buffer.from(json, 'utf8'))
  }
  /** The pictures the document's text has no more let go (while it is open they are kept: an undo brings their lines back). */
  sweep(id: string, text: string): void {
    if (!existsSync(this.folder(id))) return
    const used = new Set(imagesOf(text).map((rel) => safeImageOf(rel)?.file))
    for (const name of readdirSync(this.folder(id))) if (name !== RUNS && !used.has(name)) rmSync(join(this.folder(id), name), { force: true })
  }
}
