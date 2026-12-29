import { SPEECH_RATE } from './dictation'

/** 16 kHz mono sound between its two forms: samples in [-1, 1] and a 16-bit WAV file. */

const HEADER = 44
export function pcmToWav(pcm: Float32Array): Uint8Array {
  const out = new DataView(new ArrayBuffer(HEADER + pcm.length * 2))
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  out.setUint32(4, 36 + pcm.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  out.setUint32(16, 16, true)
  out.setUint16(20, 1, true) // PCM
  out.setUint16(22, 1, true) // mono
  out.setUint32(24, SPEECH_RATE, true)
  out.setUint32(28, SPEECH_RATE * 2, true)
  out.setUint16(32, 2, true)
  out.setUint16(34, 16, true)
  str(36, 'data')
  out.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) out.setInt16(HEADER + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true)
  return new Uint8Array(out.buffer)
}

/** A WAV made by pcmToWav, back to samples. */
export function wavToPcm(wav: Uint8Array): Float32Array {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  const pcm = new Float32Array(Math.max(0, (wav.byteLength - HEADER) >> 1))
  for (let i = 0; i < pcm.length; i++) pcm[i] = view.getInt16(HEADER + i * 2, true) / 0x8000
  return pcm
}

/** Pieces of sound end to end. */
export function joinPcm(parts: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
