import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { ModelFiles } from './modelFiles'
import { TranscribeAborted, type SpeechEngine, type SpeechJob } from './speechEngine'

/** whisper.cpp (whisper-cli, MIT, shipped with the app): a process per recording, on the CPU. */
export class WhisperEngine implements SpeechEngine {
  constructor(
    private readonly cli: string,
    private readonly files: ModelFiles,
  ) {}

  async transcribe({ model, wav, language, signal }: SpeechJob): Promise<string> {
    if (!existsSync(this.cli)) throw new Error('whisper-cli не найден в составе приложения')
    if (signal.aborted) throw new TranscribeAborted()
    const base = join(tmpdir(), `qvarch-${randomUUID()}`)
    try {
      writeFileSync(`${base}.wav`, wav)
      const threads = String(Math.max(2, Math.min(8, cpus().length - 1)))
      await new Promise<void>((resolve, reject) => {
        const proc = spawn(this.cli, ['-m', this.files.path(model.files[0]), '-f', `${base}.wav`, '-l', language, '-t', threads, '-nt', '-otxt', '-of', base], {
          windowsHide: true,
          cwd: dirname(this.cli),
        })
        signal.addEventListener('abort', () => proc.kill(), { once: true })
        let err = ''
        proc.stderr.on('data', (d) => (err = (err + String(d)).slice(-2000)))
        proc.on('error', reject)
        proc.on('exit', (code) => {
          if (signal.aborted) reject(new TranscribeAborted())
          else if (code === 0) resolve()
          else reject(new Error(`whisper-cli: код ${code}. ${err.split('\n').slice(-3).join(' ')}`))
        })
      })
      return readFileSync(`${base}.txt`, 'utf8')
        .replace(/\[[^\]]*\]/g, ' ') // [music], [BLANK_AUDIO] …
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    } finally {
      // temp files never stay behind, whatever happened
      rmSync(`${base}.wav`, { force: true })
      rmSync(`${base}.txt`, { force: true })
    }
  }

  /** (its running process is stopped by the job's signal) */
  stop(): void {}
}
