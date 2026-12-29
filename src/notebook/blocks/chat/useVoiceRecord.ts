import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { VOICE_MAX_SEC } from '@shared/transport/chat'
import { remoteError } from '@shared/remoteError'
import { startRecording, toWav16k, type Recording } from '@renderer/lib/recorder'

/** Shorter than this — a press by mistake: nothing was said. */
const SHORTEST_SEC = 0.7

/**
 * A voice message in a chat's input: recorded (its seconds and level shown), then held — listened to, sent, made words
 * or dropped: it is never sent by itself, at its longest it only stops. Leaving the chat (another room) drops it.
 */
export function useVoiceRecord(room: () => string) {
  const recording = ref(false)
  const sec = ref(0)
  const level = ref(0)
  const error = ref('')
  /** The voice recorded, not sent yet. */
  const recorded = shallowRef<{ blob: Blob; sec: number }>()
  /** Its words are being read. */
  const reading = ref(false)
  let words: Promise<string> | undefined
  let rec: Recording | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let started = 0
  /** Another recording or none since: what an earlier one still waited for is not wanted. */
  let turn = 0

  function stopTimer(): void {
    clearInterval(timer)
    timer = undefined
    recording.value = false
    level.value = 0
  }
  async function start(): Promise<void> {
    if (recording.value) return
    drop()
    const mine = turn
    try {
      const opened = await startRecording('voice')
      // (the chat left while the microphone was opening)
      if (mine !== turn) return opened.cancel()
      rec = opened
    } catch (e) {
      if (mine === turn) error.value = `Микрофон недоступен: ${remoteError(e)}`
      return
    }
    started = performance.now()
    sec.value = 0
    recording.value = true
    timer = setInterval(() => {
      sec.value = (performance.now() - started) / 1000
      level.value = rec?.level() ?? 0
      if (sec.value >= VOICE_MAX_SEC) void finish()
    }, 100)
  }
  /** Recorded: held till one says what to do with it. */
  async function finish(): Promise<void> {
    const r = rec
    if (!r || !recording.value) return
    const mine = turn
    rec = undefined
    stopTimer()
    const { blob, durationSec } = await r.stop()
    if (mine === turn && durationSec >= SHORTEST_SEC) recorded.value = { blob, sec: durationSec }
  }
  /** Not wanted: the one being recorded or held is dropped. */
  function drop(): void {
    turn++
    rec?.cancel()
    rec = undefined
    stopTimer()
    recorded.value = undefined
    words = undefined
    reading.value = false
    error.value = ''
  }
  /** The held voice's words (the local recognizer); undefined — none were read (said why), or it was dropped meanwhile. */
  async function toWords(): Promise<string | undefined> {
    const voice = recorded.value
    if (!voice || reading.value) return undefined
    const mine = turn
    reading.value = true
    error.value = ''
    try {
      words ??= toWav16k(voice.blob).then((wav) => window.qa.vaultTranscribe(wav, `chat-draft-${crypto.randomUUID()}`))
      const text = (await words).trim()
      if (mine !== turn) return undefined
      if (!text) error.value = 'Слов не распознано — можно отправить голосовым'
      return text || undefined
    } catch (e) {
      if (mine !== turn) return undefined
      // (asked anew next time)
      words = undefined
      error.value = remoteError(e)
      return undefined
    } finally {
      if (mine === turn) reading.value = false
    }
  }
  watch(room, drop)
  onBeforeUnmount(drop)
  return { recording, sec, level, error, recorded, reading, start, finish, drop, toWords }
}
export type VoiceRecord = ReturnType<typeof useVoiceRecord>
