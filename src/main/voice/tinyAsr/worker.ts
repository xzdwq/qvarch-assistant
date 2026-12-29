import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import type { FromTinyAsr, ToTinyAsr } from './protocol'
import { PhraseReader } from './phraseReader'
import { TinyAsrLibrary } from './tinyAsrLibrary'

/** TinyASR's own process: the library holds its thread while it reads, the app stays smooth; the models stay loaded. */
const say = (m: FromTinyAsr): void => process.parentPort.postMessage(m)
let library: TinyAsrLibrary | undefined
let reader: PhraseReader | undefined

const gunzipped = (path: string): Uint8Array => gunzipSync(readFileSync(path))
/** Each message's work. */
const DO: { [K in ToTinyAsr['type']]: (m: Extract<ToTinyAsr, { type: K }>) => void } = {
  start: (m) => {
    library ??= new TinyAsrLibrary(new Uint8Array(readFileSync(m.wasm)), { asr: gunzipped(m.files.asr), vad: gunzipped(m.files.vad), lid: gunzipped(m.files.lid) })
    reader = new PhraseReader(library, m.language, (text) => say({ type: 'phrase', text }))
  },
  sound: (m) => reader?.push(m.pcm),
  end: () => {
    if (!reader) return
    reader.finish()
    reader = undefined
    say({ type: 'done' })
  },
}
process.parentPort.on('message', ({ data }: { data: ToTinyAsr }) => {
  try {
    ;(DO[data.type] as (m: ToTinyAsr) => void)(data)
  } catch (e) {
    // (told once: the rest of its sound goes nowhere)
    reader = undefined
    say({ type: 'failed', message: e instanceof Error ? e.message : String(e) })
  }
})
