import type { SpeechLanguage, TinyAsrPart } from '../../../shared/voice/speechModels'

/** What TinyASR's process is told: speech starts, its sound, its end — one at a time. */
export type ToTinyAsr =
  | { type: 'start'; wasm: string; files: Record<TinyAsrPart, string>; language: SpeechLanguage }
  | { type: 'sound'; pcm: Float32Array }
  | { type: 'end' }
/** What it answers: each phrase, then `done` — or why it failed. */
export type FromTinyAsr = { type: 'phrase'; text: string } | { type: 'done' } | { type: 'failed'; message: string }
