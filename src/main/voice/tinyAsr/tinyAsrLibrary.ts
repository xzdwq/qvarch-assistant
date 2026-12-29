import { SPOKEN_LANGUAGES, type SpokenLanguage } from '../../../shared/voice/speechModels'
import type { SpeechEar } from './phraseReader'

/** The functions of tinyasr.wasm used here (its C API: include/tinyasr.h, tinylid.h); pointers are numbers. */
interface TinyAsrExports {
  memory: WebAssembly.Memory
  tinyasr_alloc(n: number): number
  tinyasr_dealloc(p: number, n: number): void
  tinyasr_load(asr: number, asrLen: number, vad: number, vadLen: number, err: number, errLen: number): number
  tinyasr_file_new(models: number, lang: number, beam: number, err: number, errLen: number): number
  tinyasr_file_push(file: number, pcm: number, n: number): void
  tinyasr_file_finish(file: number): void
  tinyasr_file_next(file: number): number
  tinyasr_file_free(file: number): void
  tinylid_load(model: number, len: number): number
  tinylid_set_vad(model: number, vad: number, len: number): number
  tinylid_speech(model: number, pcm: number, n: number, out: number): bigint
  tinylid_detect(model: number, pcm: number, n: number, candidates: number, lang: number, langLen: number, sure: number): number
}
/** Room for the library's error text / a language code. */
const ERR_LEN = 512
const LANG_LEN = 32

/**
 * TinyASR (Apache-2.0, github.com/dkaraush/tinyasr) — its WebAssembly build with the models loaded: one thread, every
 * call holds its caller (used in a process of its own).
 */
export class TinyAsrLibrary implements SpeechEar {
  private readonly x: TinyAsrExports
  private readonly models: number
  private readonly lid: number

  constructor(wasm: Uint8Array<ArrayBuffer>, files: { asr: Uint8Array; vad: Uint8Array; lid: Uint8Array }) {
    const now = (): number => performance.now() / 1000
    this.x = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { now } }).exports as unknown as TinyAsrExports
    this.models = this.withError((err) => this.withBytes(files.asr, (a) => this.withBytes(files.vad, (v) => this.x.tinyasr_load(a, files.asr.length, v, files.vad.length, err, ERR_LEN))))
    this.lid = this.withBytes(files.lid, (p) => this.x.tinylid_load(p, files.lid.length))
    if (!this.lid) throw new Error('Модель определения языка не читается')
    if (this.withBytes(files.vad, (p) => this.x.tinylid_set_vad(this.lid, p, files.vad.length)) !== 0) throw new Error('Модель поиска речи не читается')
  }

  speech(pcm: Float32Array): number {
    if (!pcm.length) return 0
    return this.withRoom(pcm.length * 4, (out) => this.withSound(pcm, (p) => Math.max(0, Number(this.x.tinylid_speech(this.lid, p, pcm.length, out)))))
  }
  language(pcm: Float32Array): { language: SpokenLanguage; sure: number } | undefined {
    return this.withRoom(LANG_LEN, (lang) =>
      this.withRoom(4, (sure) => {
        const found = this.withSound(pcm, (p) => this.withText(SPOKEN_LANGUAGES.join(','), (c) => this.x.tinylid_detect(this.lid, p, pcm.length, c, lang, LANG_LEN, sure)))
        const language = SPOKEN_LANGUAGES.find((l) => l === this.text(lang))
        return found === 1 && language ? { language, sure: new DataView(this.x.memory.buffer).getFloat32(sure, true) } : undefined
      }),
    )
  }
  words(pcm: Float32Array, language: SpokenLanguage): string {
    const file = this.withError((err) => this.withText(language, (l) => this.x.tinyasr_file_new(this.models, l, 0, err, ERR_LEN)))
    try {
      this.withSound(pcm, (p) => this.x.tinyasr_file_push(file, p, pcm.length))
      this.x.tinyasr_file_finish(file)
      const words: string[] = []
      for (let piece = this.x.tinyasr_file_next(file); piece; piece = this.x.tinyasr_file_next(file)) words.push(...(JSON.parse(this.text(piece)) as Array<{ text: string }>).map((w) => w.text))
      return words.join(' ')
    } finally {
      this.x.tinyasr_file_free(file)
    }
  }

  // ---------- its memory: every buffer given back (the views are made anew — a call may grow the memory) ----------
  private withRoom<T>(n: number, use: (p: number) => T): T {
    const p = this.x.tinyasr_alloc(n)
    if (!p) throw new Error('Не хватает памяти для распознавания')
    try {
      return use(p)
    } finally {
      this.x.tinyasr_dealloc(p, n)
    }
  }
  private withBytes<T>(bytes: Uint8Array, use: (p: number) => T): T {
    return this.withRoom(bytes.length, (p) => {
      new Uint8Array(this.x.memory.buffer).set(bytes, p)
      return use(p)
    })
  }
  private withSound<T>(pcm: Float32Array, use: (p: number) => T): T {
    return this.withBytes(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), use)
  }
  private withText<T>(s: string, use: (p: number) => T): T {
    return this.withBytes(new TextEncoder().encode(`${s}\0`), use)
  }
  /** A call that makes something: 0 — failed, its reason thrown. */
  private withError(make: (err: number) => number): number {
    return this.withRoom(ERR_LEN, (err) => {
      new Uint8Array(this.x.memory.buffer)[err] = 0
      const made = make(err)
      if (!made) throw new Error(`TinyASR: ${this.text(err) || 'неизвестная ошибка'}`)
      return made
    })
  }
  private text(p: number): string {
    const memory = new Uint8Array(this.x.memory.buffer)
    return new TextDecoder().decode(memory.subarray(p, memory.indexOf(0, p)))
  }
}
