import { SPEECH_RATE } from '@shared/voice/dictation'
import { joinPcm } from '@shared/voice/wav'
import { openMic } from './recorder'

/** The microphone as samples (16 kHz mono), piece by piece — speech recognized while it is spoken. */
export interface PcmCapture {
  /** Live input level 0..1 (for the meter). */
  level(): number
  /** Turned off; resolved when its last piece is given. */
  stop(): Promise<void>
  /** Turned off at once, nothing more given. */
  cancel(): void
}
/** Chromium's reader of a track's sound (not in TypeScript's DOM types yet). */
declare class MediaStreamTrackProcessor {
  constructor(o: { track: MediaStreamTrack })
  readonly readable: ReadableStream<AudioData>
}

/** A piece given is about this long. */
const PIECE = SPEECH_RATE / 5
/** The sound is this late behind the microphone: what was just said is waited for. */
const TAIL_MS = 200

/** `lost` — the microphone is gone (unplugged). */
export async function capturePcm(sound: (pcm: Float32Array) => void, lost: () => void): Promise<PcmCapture> {
  const mic = await openMic(true)
  // (the engine at the recognizer's rate: it converts the microphone's own)
  const ctx = new AudioContext({ sampleRate: SPEECH_RATE })
  const dest = new MediaStreamAudioDestinationNode(ctx, { channelCount: 1 })
  ctx.createMediaStreamSource(mic).connect(dest)
  const reader = new MediaStreamTrackProcessor({ track: dest.stream.getAudioTracks()[0] }).readable.getReader()
  mic.getAudioTracks()[0]?.addEventListener('ended', lost)

  let on = true
  let peak = 0
  let parts: Float32Array[] = []
  let held = 0
  const give = (): void => {
    if (held) sound(joinPcm(parts))
    parts = []
    held = 0
  }
  const release = (): void => {
    on = false
    void reader.cancel().catch(() => undefined)
    // (stopped by us: no `ended` comes)
    for (const t of mic.getTracks()) t.stop()
    void ctx.close()
  }
  const reading = (async () => {
    for (;;) {
      const { value, done } = await reader.read()
      if (done || !value) return
      const pcm = new Float32Array(value.numberOfFrames)
      value.copyTo(pcm, { planeIndex: 0, format: 'f32-planar' })
      value.close()
      if (!on) return
      peak = pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
      parts.push(pcm)
      held += pcm.length
      if (held >= PIECE) give()
    }
  })().catch(() => undefined)

  return {
    level: () => Math.min(1, peak * 1.4),
    async stop() {
      await new Promise((ok) => setTimeout(ok, TAIL_MS))
      release()
      await reading
      give()
    },
    cancel() {
      release()
      parts = []
      held = 0
    },
  }
}
