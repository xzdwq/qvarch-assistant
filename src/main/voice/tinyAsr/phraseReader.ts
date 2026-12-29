import { SPEECH_RATE } from '../../../shared/voice/dictation'
import { joinPcm } from '../../../shared/voice/wav'
import { SPOKEN_LANGUAGES, type SpeechLanguage, type SpokenLanguage } from '../../../shared/voice/speechModels'

/** What the reader needs of the library (tinyAsrLibrary.ts): how much speech there is, its language, its words. */
export interface SpeechEar {
  /** samples of speech in the sound (silence and noise left out) */
  speech(pcm: Float32Array): number
  /** the language spoken and how sure it is (0..1); undefined — no speech */
  language(pcm: Float32Array): { language: SpokenLanguage; sure: number } | undefined
  /** '' — no words (another language spoken, too) */
  words(pcm: Float32Array, language: SpokenLanguage): string
}

const seconds = (s: number): number => Math.round(s * SPEECH_RATE)
/** The sound is looked at every so often. */
const STEP = seconds(0.3)
/** Before the speech: this much is kept (its first sound must not be cut). */
const LEAD = seconds(0.9)
/** Speech is looked for in the last seconds only (a long phrase costs no more than a short one). */
const WINDOW = seconds(4)
/** No speech added for this long — the phrase is over (the detector keeps 0.2 s after a word: ~0.8 s of silence). */
const PAUSE = seconds(0.6)
/** The end of the pause goes to the next phrase: a word may have just begun there. */
const NEXT_LEAD = seconds(0.35)
/** Less sure of the language than this — the language of the phrase before is taken. */
const UNSURE = 0.05

/**
 * Speech cut into phrases by its pauses, each read as a whole in its own language: the recognizer takes one language at
 * a time and gives nothing for another, so «auto» tells the language of every phrase, and tries the other one when
 * nothing was read.
 */
export class PhraseReader {
  private sound: Float32Array = new Float32Array()
  /** up to here the sound was looked at */
  private seen = 0
  private speaking = false
  private last?: SpokenLanguage

  constructor(
    private readonly ear: SpeechEar,
    private readonly language: SpeechLanguage,
    private readonly phrase: (text: string) => void,
  ) {}

  push(pcm: Float32Array): void {
    this.sound = joinPcm([this.sound, pcm])
    while (this.sound.length - this.seen >= STEP) {
      this.seen += STEP
      this.look()
    }
  }
  /** No more sound: what is left is the last phrase. */
  finish(): void {
    if (this.speaking || this.ear.speech(this.sound) > 0) this.read(this.sound)
    this.sound = new Float32Array()
    this.seen = 0
  }

  private look(): void {
    const end = this.seen
    if (!this.speaking) {
      this.speaking = this.ear.speech(this.sound.subarray(Math.max(0, end - LEAD), end)) > 0
      if (!this.speaking) this.drop(end - LEAD)
      return
    }
    const from = Math.max(0, end - WINDOW)
    const spoken = this.ear.speech(this.sound.subarray(from, end))
    if (end - PAUSE <= from || spoken !== this.ear.speech(this.sound.subarray(from, end - PAUSE))) return
    this.read(this.sound.subarray(0, end - NEXT_LEAD))
    this.speaking = false
    this.drop(end - NEXT_LEAD)
  }
  /** The first `n` samples are not needed any more. */
  private drop(n: number): void {
    if (n <= 0) return
    this.sound = this.sound.slice(n)
    this.seen -= n
  }

  private read(pcm: Float32Array): void {
    for (const language of this.languagesFor(pcm)) {
      const text = this.ear.words(pcm, language).trim()
      if (!text) continue
      this.last = language
      return this.phrase(text)
    }
  }
  /** The languages to read a phrase in, the likeliest first. */
  private languagesFor(pcm: Float32Array): SpokenLanguage[] {
    if (this.language !== 'auto') return [this.language]
    const told = this.ear.language(pcm)
    const first = told && (told.sure >= UNSURE || !this.last) ? told.language : (this.last ?? SPOKEN_LANGUAGES[0])
    return [first, ...SPOKEN_LANGUAGES.filter((l) => l !== first)]
  }
}
