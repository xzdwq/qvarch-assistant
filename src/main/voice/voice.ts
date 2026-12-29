import { app } from 'electron'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import type { Settings, VoiceState } from '../../shared/types'
import { speechLanguageOr, speechModel, speechModelOr, SPEECH_MODELS, type SpeechEngineId, type SpeechLanguage } from '../../shared/voice/speechModels'
import { joinPcm, pcmToWav } from '../../shared/voice/wav'
import { ModelFiles } from './modelFiles'
import { TranscribeAborted, type ListenEvents, type Listening, type SpeechEngine } from './speechEngine'
import { TinyAsrEngine } from './tinyAsr/tinyAsrEngine'
import { WhisperEngine } from './whisperEngine'

/** The key of the dictation among the recordings being transcribed (an engine that reads whole recordings only). */
const DICTATION_KEY = 'dictation'

/**
 * Voice notes, call recordings and dictation — all local:
 *  audio      — saved as files in data/audio/<day>/<id>.webm;
 *  transcribe — a model of the user's choice read by its engine (speechModels), no network; the models are downloaded
 *               on request and can be deleted to free the space.
 */
export class Voice {
  private readonly files: ModelFiles
  private readonly engines: Record<SpeechEngineId, SpeechEngine>
  private downloading?: { id: string; progress: number }
  private error?: string
  private busy: string[] = []

  constructor(
    private root: string,
    private prefs: () => Settings['voice'],
    private onChange: (s: VoiceState) => void,
    /** a built script of the main process by its name */
    script: (file: string) => string = (f) => f,
  ) {
    this.files = new ModelFiles(join(root, 'models'))
    const shipped = (...path: string[]): string => join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'), ...path)
    this.engines = {
      whisper: new WhisperEngine(shipped('whisper', 'whisper-cli.exe'), this.files),
      tinyasr: new TinyAsrEngine({ worker: script('tinyAsrWorker.js'), wasm: shipped('tinyasr', 'tinyasr.wasm'), files: this.files }),
    }
  }

  private get model() {
    return speechModelOr(this.prefs().model)
  }
  state(): VoiceState {
    const model = this.model
    return {
      modelReady: this.files.ready(model),
      model: model.id,
      models: SPEECH_MODELS.map((m) => ({ id: m.id, ready: this.files.ready(m) })),
      downloading: this.downloading ? { ...this.downloading } : undefined,
      error: this.error,
      busy: [...this.busy],
    }
  }
  private changed(): void {
    this.onChange(this.state())
  }

  // ---------- audio files ----------

  /** Saves a recording; returns its path relative to the data folder. */
  saveAudio(day: string, id: string, bytes: Uint8Array): string {
    const rel = join('audio', day, `${id}.webm`)
    const file = join(this.root, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    return rel.replace(/\\/g, '/')
  }
  private audioPath(rel: string): string {
    const file = join(this.root, rel)
    // only files inside data/audio
    // (with the separator: «audioX/…» next to it is outside)
    if (!file.startsWith(join(this.root, 'audio') + sep)) throw new Error('Недопустимый путь')
    return file
  }
  readAudio(rel: string): Uint8Array {
    return readFileSync(this.audioPath(rel))
  }
  removeAudio(rel: string): void {
    rmSync(this.audioPath(rel), { force: true })
  }

  // ---------- models ----------

  async downloadModel(id: string): Promise<void> {
    const m = speechModel(id)
    if (!m) throw new Error('Неизвестная модель')
    if (this.files.ready(m)) return
    if (this.downloading) throw new Error('Уже скачивается другая модель')
    this.downloading = { id, progress: 0 }
    this.error = undefined
    this.changed()
    try {
      await this.files.download(m, (progress) => {
        this.downloading = { id, progress }
        this.changed()
      })
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e)
      throw e
    } finally {
      this.downloading = undefined
      this.changed()
    }
  }
  deleteModel(id: string): void {
    const m = speechModel(id)
    if (m) this.files.remove(m)
    this.changed()
  }

  // ---------- speech to text ----------

  /** Why speech cannot be made words now; undefined — it can. */
  problem(): string | undefined {
    if (!this.prefs().enabled) return 'Расшифровка выключена в настройках'
    return this.files.ready(this.model) ? undefined : 'Модель распознавания не скачана — Настройки → «Голос»'
  }

  /** The recording being read (only one at a time — several would starve the CPU). */
  private running?: { key: string; abort: AbortController }
  /** Waiting ones (FIFO); a cancelled one is simply dropped. */
  private queue: Array<{ key: string; start: () => void; cancel: () => void }> = []

  /** Stops a transcription (running or queued) — e.g. the note is being deleted. */
  cancel(key: string): void {
    const q = this.queue.findIndex((j) => j.key === key)
    if (q >= 0) this.queue.splice(q, 1)[0].cancel()
    if (this.running?.key === key) this.running.abort.abort()
  }

  /** The language set for all speech. */
  get language(): SpeechLanguage {
    return speechLanguageOr(this.prefs().language)
  }
  /** WAV (16 kHz mono, prepared by the renderer) → text (queued). */
  transcribe(key: string, wav: Uint8Array, language = this.language): Promise<string> {
    const problem = this.problem()
    if (problem) return Promise.reject(new Error(problem))
    const { model } = this
    this.busy = [...this.busy.filter((x) => x !== key), key]
    this.changed()
    const over = () => {
      this.busy = this.busy.filter((x) => x !== key)
      this.changed()
    }
    return new Promise<string>((resolve, reject) => {
      const start = () => {
        const abort = new AbortController()
        this.running = { key, abort }
        this.engines[model.engine]
          .transcribe({ model, wav, language, signal: abort.signal })
          .then(resolve, reject)
          .finally(() => {
            this.running = undefined
            over()
            this.queue.shift()?.start()
          })
      }
      const cancel = () => {
        reject(new TranscribeAborted())
        over()
      }
      if (this.running) this.queue.push({ key, start, cancel })
      else start()
    })
  }

  /** Live speech → its phrases: as they are spoken, or — the engine reads whole recordings only — all at its end. */
  listen(language: SpeechLanguage, events: ListenEvents): Listening {
    const { model } = this
    const engine = this.engines[model.engine]
    return engine.listen?.({ model, language, ...events }) ?? this.listenWhole(language, events)
  }
  private listenWhole(language: SpeechLanguage, { phrase, failed }: ListenEvents): Listening {
    const parts: Float32Array[] = []
    let cancelled = false
    return {
      push: (pcm) => void parts.push(pcm),
      finish: async () => {
        try {
          const text = await this.transcribe(DICTATION_KEY, pcmToWav(joinPcm(parts)), language)
          if (text && !cancelled) phrase(text)
        } catch (e) {
          if (!cancelled) failed(e instanceof Error ? e.message : String(e))
        }
      },
      cancel: () => {
        cancelled = true
        this.cancel(DICTATION_KEY)
      },
    }
  }

  /** On quit: stop whatever is running, drop the queue. */
  stop(): void {
    for (const j of this.queue.splice(0)) j.cancel()
    this.running?.abort.abort()
    for (const e of Object.values(this.engines)) e.stop()
  }
}
