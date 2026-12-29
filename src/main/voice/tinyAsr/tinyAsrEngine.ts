import { utilityProcess, type UtilityProcess } from 'electron'
import { transcriptOf } from '../../../shared/voice/dictation'
import { TINYASR_FILES, type SpeechLanguage, type TinyAsrPart } from '../../../shared/voice/speechModels'
import { wavToPcm } from '../../../shared/voice/wav'
import type { ModelFiles } from '../modelFiles'
import { TranscribeAborted, type ListenEvents, type Listening, type SpeechEngine, type SpeechJob } from '../speechEngine'
import type { FromTinyAsr, ToTinyAsr } from './protocol'

/** Not used for this long, its process goes (it holds ~100 MB). */
const IDLE_MS = 5 * 60_000
/** A recording goes to the process in pieces of this many samples. */
const PIECE = 160_000

interface TinyAsrPaths {
  worker: string
  wasm: string
  files: ModelFiles
}

/** One TinyASR process, made when first needed: reads one speech at a time. */
class TinyAsrProcess {
  private proc?: UtilityProcess
  private idle?: ReturnType<typeof setTimeout>
  private current?: { events: ListenEvents; done: () => void }

  constructor(private readonly paths: TinyAsrPaths) {}

  listen(language: SpeechLanguage, events: ListenEvents): Listening {
    // (one that was not ended: its place is taken)
    if (this.current) this.kill()
    clearTimeout(this.idle)
    let done!: () => void
    const ended = new Promise<void>((ok) => (done = ok))
    const mine = (this.current = { events, done })
    const say = (m: ToTinyAsr): void => void (this.current === mine && this.running().postMessage(m))
    const files = Object.fromEntries(Object.entries(TINYASR_FILES).map(([part, f]) => [part, this.paths.files.path(f)])) as Record<TinyAsrPart, string>
    say({ type: 'start', wasm: this.paths.wasm, files, language })
    return {
      push: (pcm) => say({ type: 'sound', pcm }),
      finish: () => (say({ type: 'end' }), ended),
      // (it may be in the middle of a long read: only its end stops it)
      cancel: () => void (this.current === mine && this.kill()),
    }
  }
  kill(): void {
    clearTimeout(this.idle)
    const cur = this.current
    this.current = undefined
    this.proc?.kill()
    this.proc = undefined
    cur?.done()
  }

  private running(): UtilityProcess {
    if (this.proc) return this.proc
    const proc = (this.proc = utilityProcess.fork(this.paths.worker, [], { serviceName: 'Qvarch Speech' }))
    proc.on('message', (m: FromTinyAsr) => void (this.proc === proc && this.heard(m)))
    proc.on('exit', (code) => {
      if (this.proc !== proc) return
      this.proc = undefined
      this.end(`Процесс распознавания завершился (код ${code})`)
    })
    return proc
  }
  private heard(m: FromTinyAsr): void {
    switch (m.type) {
      case 'phrase':
        return this.current?.events.phrase(m.text)
      case 'done':
        return this.end()
      case 'failed':
        return this.end(m.message)
      default:
        return m satisfies never
    }
  }
  /** The speech is over; the process stays a while for the next one. */
  private end(failed?: string): void {
    const cur = this.current
    this.current = undefined
    if (failed) cur?.events.failed(failed)
    cur?.done()
    clearTimeout(this.idle)
    this.idle = setTimeout(() => this.kill(), IDLE_MS)
    this.idle.unref()
  }
}

/** TinyASR: recordings and live speech in processes apart — a long recording being read never holds the dictation. */
export class TinyAsrEngine implements SpeechEngine {
  private readonly recordings: TinyAsrProcess
  private readonly live: TinyAsrProcess
  constructor(paths: TinyAsrPaths) {
    this.recordings = new TinyAsrProcess(paths)
    this.live = new TinyAsrProcess(paths)
  }

  async transcribe({ wav, language, signal }: SpeechJob): Promise<string> {
    const phrases: string[] = []
    const errors: string[] = []
    const listening = this.recordings.listen(language, { phrase: (t) => phrases.push(t), failed: (m) => errors.push(m) })
    signal.addEventListener('abort', () => listening.cancel(), { once: true })
    const pcm = wavToPcm(wav)
    for (let at = 0; at < pcm.length; at += PIECE) listening.push(pcm.slice(at, at + PIECE))
    await listening.finish()
    if (signal.aborted) throw new TranscribeAborted()
    if (errors.length) throw new Error(errors[0])
    return transcriptOf(phrases)
  }
  listen({ language, phrase, failed }: { language: SpeechLanguage } & ListenEvents): Listening {
    return this.live.listen(language, { phrase, failed })
  }
  stop(): void {
    this.recordings.kill()
    this.live.kill()
  }
}
