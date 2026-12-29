import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { modelBytes, type ModelFile, type SpeechModel } from '../../shared/voice/speechModels'

/** How often a download tells its progress. */
const REPORT_MS = 300

/** The speech models' files on disk (data/models): downloaded (checked by SHA-256), found, deleted. */
export class ModelFiles {
  constructor(private readonly dir: string) {}

  path(f: ModelFile): string {
    return join(this.dir, f.name)
  }
  private has(f: ModelFile): boolean {
    const p = this.path(f)
    return existsSync(p) && statSync(p).size === f.bytes
  }
  ready(m: SpeechModel): boolean {
    return m.files.every((f) => this.has(f))
  }

  /** Every file of the model that is not here yet; `progress` — of the whole model, 0..1. */
  async download(m: SpeechModel, progress: (part: number) => void): Promise<void> {
    const total = modelBytes(m)
    let before = 0
    for (const f of m.files) {
      if (!this.has(f)) await this.fetchFile(f, (got) => progress((before + got) / total))
      before += f.bytes
    }
  }
  private async fetchFile(f: ModelFile, progress: (got: number) => void): Promise<void> {
    const target = this.path(f)
    const part = `${target}.part`
    mkdirSync(dirname(target), { recursive: true })
    try {
      const res = await fetch(f.url)
      if (!res.ok || !res.body) throw new Error(`Загрузка модели: HTTP ${res.status}`)
      const hash = createHash('sha256')
      let got = 0
      let lastReport = 0
      /** The chunks passed on: hashed, the progress told. */
      const counted = async function* (chunks: AsyncIterable<Uint8Array>) {
        for await (const chunk of chunks) {
          hash.update(chunk)
          got += chunk.length
          if (Date.now() - lastReport > REPORT_MS) {
            lastReport = Date.now()
            progress(got)
          }
          yield chunk
        }
      }
      // (a failure of either end — the disk full, the network — ends it all with that error)
      await pipeline(counted(res.body as unknown as AsyncIterable<Uint8Array>), createWriteStream(part))
      if (hash.digest('hex') !== f.sha256) throw new Error('Контрольная сумма модели не совпала — файл удалён')
      renameSync(part, target)
    } catch (e) {
      rmSync(part, { force: true })
      throw e
    }
  }

  remove(m: SpeechModel): void {
    for (const f of m.files) rmSync(this.path(f), { force: true })
  }
}
