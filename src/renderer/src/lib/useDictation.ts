import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { DICTATION_IDLE, type DictationPhase, type DictationState } from '@shared/voice/dictation'
import { remoteError } from '@shared/remoteError'
import { capturePcm, type PcmCapture } from './pcmCapture'

/**
 * The window's side of the dictation (main/voice/dictation leads it): the microphone on and off by its phase, the
 * sound sent, its level and time shown.
 */
export function useDictation() {
  const tell = window.qa.dictationTell
  const state = shallowRef<DictationState>(DICTATION_IDLE)
  const level = ref(0)
  const sec = ref(0)
  /** The microphone (opening — a promise; undefined in it — it could not be opened). */
  let mic: Promise<PcmCapture | undefined> | undefined
  let timer: ReturnType<typeof setInterval> | undefined

  function micOn(): void {
    if (mic) return
    const opening = capturePcm(
      (pcm) => mic === opening && tell({ type: 'sound', pcm }),
      () => tell({ type: 'stop' }),
    ).catch((e) => (tell({ type: 'failed', message: `Микрофон недоступен: ${remoteError(e)}` }), undefined))
    mic = opening
    const t0 = Date.now()
    sec.value = 0
    void opening.then((m) => {
      if (!m || mic !== opening) return
      timer = setInterval(() => {
        level.value = m.level()
        sec.value = (Date.now() - t0) / 1000
      }, 120)
    })
  }
  function meterOff(): void {
    clearInterval(timer)
    level.value = 0
  }
  async function micEnd(): Promise<void> {
    const ending = mic
    await (await ending)?.stop()
    meterOff()
    if (mic !== ending) return
    mic = undefined
    tell({ type: 'soundEnd' })
  }
  function micOff(): void {
    void mic?.then((m) => m?.cancel())
    mic = undefined
    meterOff()
  }
  /** What the microphone does in each phase. */
  const MIC: Record<DictationPhase, () => unknown> = { idle: micOff, listening: micOn, finishing: micEnd, held: micOff, error: micOff }

  const off = window.qa.onDictation((s) => {
    const before = state.value.phase
    state.value = s
    if (s.phase !== before) void MIC[s.phase]()
  })
  // (the window loaded anew: what went on before it has no microphone any more)
  tell({ type: 'cancel' })
  tell({ type: 'keyCapture', on: false })
  onBeforeUnmount(() => {
    off()
    micOff()
    tell({ type: 'cancel' })
  })
  return { state, level, sec, aim: () => tell({ type: 'aim' }), press: () => tell({ type: 'press' }), close: () => tell({ type: 'cancel' }) }
}
