import { reactive, toRaw } from 'vue'
import { setRunWaiting } from './runWaits'
import type { SshPassword } from './shellApproval'

/**
 * The SSH passwords asked for in the blocks themselves: a run on a server whose session has no password kept (or the
 * kept one did not fit) shows a field in its own block — never a dialog elsewhere. Its run waits meanwhile (the AI's
 * tools and the harness learn it at once); an answer, «Отмена», «Стоп» or the run's time limit ends the question.
 */
export interface BlockPasswordAsk {
  /** Why it is asked (whose password, or that the last one did not fit). */
  reason: string
  /** The person's answer (none — cancelled). */
  answer: (a?: SshPassword) => void
}

const asks = reactive(new Map<string, BlockPasswordAsk>())
const idOf = (notePath: string, key: string) => `${notePath}#${key}`

/** What a block's run asks for now (none — no password asked). */
export const blockPasswordAskOf = (notePath: string, key: string): BlockPasswordAsk | undefined => asks.get(idOf(notePath, key))

/** A password asked in the block `key` of `notePath` until answered or `signal` aborts (none then). */
export function askPasswordInBlock(notePath: string, key: string, reason: string, signal: AbortSignal): Promise<SshPassword | undefined> {
  const id = idOf(notePath, key)
  return new Promise((resolve) => {
    let over = false
    const done = (a?: SshPassword) => {
      if (over) return
      over = true
      signal.removeEventListener('abort', gone)
      // (the reactive map gives a proxy: compared as stored)
      if (toRaw(asks.get(id)) === ask) asks.delete(id)
      setRunWaiting(notePath, key, undefined)
      resolve(a)
    }
    const gone = () => done(undefined)
    const ask: BlockPasswordAsk = { reason, answer: done }
    if (signal.aborted) return done(undefined)
    asks.set(id, ask)
    setRunWaiting(notePath, key, `${reason} — введите пароль SSH или фразу ключа в поле блока`)
    signal.addEventListener('abort', gone, { once: true })
  })
}
