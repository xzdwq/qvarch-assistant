import type { SpeechLanguage, SpeechModel } from '../../shared/voice/speechModels'

/** A recording to be made words. */
export interface SpeechJob {
  model: SpeechModel
  /** 16 kHz mono WAV */
  wav: Uint8Array
  language: SpeechLanguage
  signal: AbortSignal
}
/** What is heard while one speaks. */
export interface ListenEvents {
  /** a phrase is final */
  phrase(text: string): void
  /** it broke off (nothing more comes) */
  failed(message: string): void
}
/** Speech being listened to: its sound given piece by piece (16 kHz mono samples). */
export interface Listening {
  push(pcm: Float32Array): void
  /** no more sound: resolved when the last phrase is told */
  finish(): Promise<void>
  cancel(): void
}
/** A speech-to-text engine: reads its models' files, whatever they are. */
export interface SpeechEngine {
  /** a recording → its text; aborted — rejected */
  transcribe(job: SpeechJob): Promise<string>
  /** phrases as they are spoken; none — the engine reads whole recordings only */
  listen?(o: { model: SpeechModel; language: SpeechLanguage } & ListenEvents): Listening
  /** the app quits */
  stop(): void
}
export class TranscribeAborted extends Error {
  constructor() {
    super('Расшифровка отменена')
  }
}
