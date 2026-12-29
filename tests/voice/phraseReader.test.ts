import { describe, expect, it } from 'vitest'
import { PhraseReader, type SpeechEar } from '../../src/main/voice/tinyAsr/phraseReader'
import { SPEECH_RATE, transcriptOf } from '../../src/shared/voice/dictation'
import { joinPcm, pcmToWav, wavToPcm } from '../../src/shared/voice/wav'
import type { SpeechLanguage, SpokenLanguage } from '../../src/shared/voice/speechModels'

/** Sound that tells what it is: a sample's value is its language (0 — silence). */
const VOICE: Record<SpokenLanguage, number> = { ru: 0.25, en: 0.5 }
const said = (sec: number, language: SpokenLanguage): Float32Array => new Float32Array(Math.round(sec * SPEECH_RATE)).fill(VOICE[language])
const silence = (sec: number): Float32Array => new Float32Array(Math.round(sec * SPEECH_RATE))
const heard = (pcm: Float32Array, v: number): number => pcm.reduce((n, x) => n + (x === v ? 1 : 0), 0)
const seconds = (n: number): string => (n / SPEECH_RATE).toFixed(1)

/** Words of its own language only, as the library's; `told` — what language it says it hears. */
const ear = (told?: SpokenLanguage): SpeechEar => ({
  speech: (pcm) => pcm.reduce((n, x) => n + (x ? 1 : 0), 0),
  language: (pcm) => ({ language: told ?? (heard(pcm, VOICE.ru) >= heard(pcm, VOICE.en) ? 'ru' : 'en'), sure: 0.9 }),
  words: (pcm, l) => (heard(pcm, VOICE[l]) ? `${l} ${seconds(heard(pcm, VOICE[l]))}` : ''),
})
/** The phrases of a sound given in pieces of `piece` seconds. */
function phrasesOf(sound: Float32Array, o: { language?: SpeechLanguage; told?: SpokenLanguage; piece?: number } = {}): string[] {
  const out: string[] = []
  const reader = new PhraseReader(ear(o.told), o.language ?? 'auto', (t) => out.push(t))
  const step = Math.round((o.piece ?? 0.2) * SPEECH_RATE)
  for (let at = 0; at < sound.length; at += step) reader.push(sound.slice(at, at + step))
  reader.finish()
  return out
}

describe('speech cut into phrases', () => {
  const talk = joinPcm([silence(3), said(2, 'ru'), silence(1.5), said(8, 'en'), silence(1.2), said(1, 'ru')])
  it('a phrase a pause, whole, each in its own language — however the sound comes', () => {
    for (const piece of [0.05, 0.2, 10]) expect(phrasesOf(talk, { piece }), `${piece}`).toEqual(['ru 2.0', 'en 8.0', 'ru 1.0'])
  })
  it('a short breath does not cut a phrase', () => {
    expect(phrasesOf(joinPcm([said(2, 'ru'), silence(0.4), said(2, 'ru')]))).toEqual(['ru 4.0'])
  })
  it('the language told wrong: the other one is tried — nothing said is lost', () => {
    expect(phrasesOf(said(2, 'ru'), { told: 'en' })).toEqual(['ru 2.0'])
  })
  it('a language set by the person is the only one', () => {
    expect(phrasesOf(talk, { language: 'en' })).toEqual(['en 8.0'])
  })
  it('silence — no phrases', () => {
    expect(phrasesOf(silence(5))).toEqual([])
    expect(phrasesOf(new Float32Array())).toEqual([])
  })
})

describe('the transcript of a recording', () => {
  it('one text, a new paragraph after a finished sentence of a long one', () => {
    expect(transcriptOf(['Раз.', '', 'Два.'])).toBe('Раз. Два.')
    const long = `${'слово '.repeat(60)}конец.`
    expect(transcriptOf([long, 'Дальше.'])).toBe(`${long}\n\nДальше.`)
    expect(transcriptOf([])).toBe('')
  })
  it('sound → WAV → the same sound', () => {
    const pcm = Float32Array.from([0, 0.5, -0.5, 1, -1])
    const back = wavToPcm(pcmToWav(pcm))
    expect(back.length).toBe(pcm.length)
    back.forEach((v, i) => expect(v).toBeCloseTo(pcm[i], 3))
  })
})
