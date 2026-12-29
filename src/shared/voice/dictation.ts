import type { SpeechLanguage } from './speechModels'

/** Dictation into the field the caret is in: its states as the window shows them, how phrases join the text. */

export const DICTATION_PHASES = ['idle', 'listening', 'finishing', 'held', 'error'] as const
/**
 * idle — nothing; listening — the microphone is on; finishing — the last words are being read; held — done, but some
 * text had no field to go to (it is shown, to be copied); error — it could not start or broke off.
 */
export type DictationPhase = (typeof DICTATION_PHASES)[number]
export interface DictationState {
  phase: DictationPhase
  /** Text not put into the field (its focus is elsewhere, it is gone, there was none). */
  held: string
  /** There is a field to put the text into. */
  field: boolean
  /** The language it listens for (undefined — the field is not found yet). */
  language?: SpeechLanguage
  error?: string
}
export const DICTATION_IDLE: DictationState = { phase: 'idle', held: '', field: false }
/**
 * What the window tells: the header's microphone — the pointer came to it (`aim`: the press itself takes the focus from
 * a browser page, so where the caret is is noted before it) and it is pressed (starts or ends, like the key); the
 * microphone's sound, that it is off, that it failed; the sound broke off, «Отмена»; that the settings are taking a new
 * key combination (the present one is not acted on meanwhile).
 */
export type DictationMessage =
  | { type: 'aim' }
  | { type: 'press' }
  | { type: 'sound'; pcm: Float32Array }
  | { type: 'soundEnd' }
  | { type: 'stop' }
  | { type: 'cancel' }
  | { type: 'failed'; message: string }
  | { type: 'keyCapture'; on: boolean }

/**
 * A field of the app's own that takes dictated text itself (a terminal: its text is not in the field). It stands on
 * the element with the caret under `Symbol.for(DICTATION_TAKER)`; the others are typed into as by keyboard.
 */
export interface DictationTaker {
  /** there is somewhere for the text to go now */
  takes(): boolean
  /** the character right before the caret ('' — the start) */
  before(): string
  insert(text: string): void
}
export const DICTATION_TAKER = 'qvarch.dictationTaker'

/** The sound as it is sent for recognition: mono, 16 kHz, samples in [-1, 1]. */
export const SPEECH_RATE = 16_000
/** The longest dictation (then it ends by itself, its text put in). */
export const DICTATION_MAX_SEC = 10 * 60

/** After these a phrase goes with no space: a space itself, an opening bracket or quote. */
const NO_SPACE_AFTER = /[\s([{«„“"'`/\\]$/
/** A phrase as one line (a line break would send a message or run a command in some fields). */
export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()
/** A text to put after `before` (what stands right before the caret): with a space when one is needed. */
export const spaced = (before: string, text: string): string => (text && before && !NO_SPACE_AFTER.test(before) && !/^\s/.test(text) ? ` ${text}` : text)
/** The same for a phrase as it is recognized. */
export const joinPhrase = (before: string, phrase: string): string => spaced(before, oneLine(phrase))

/** A paragraph of a transcript is at least this long. */
const PARAGRAPH_MIN = 300
/** The phrases of a recording as its transcript: end to end, a new paragraph after a finished sentence of a long one. */
export function transcriptOf(phrases: readonly string[]): string {
  const paragraphs: string[] = []
  let cur = ''
  for (const phrase of phrases.map(oneLine).filter(Boolean)) {
    cur = cur ? `${cur} ${phrase}` : phrase
    if (cur.length < PARAGRAPH_MIN || !/[.!?]$/.test(cur) || cur.endsWith('...')) continue
    paragraphs.push(cur)
    cur = ''
  }
  return [...paragraphs, cur].filter(Boolean).join('\n\n')
}
