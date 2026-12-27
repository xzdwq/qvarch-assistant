import { ProcessSupervisor } from '../process/processSupervisor'
import { runHttpScript, SCRIPT_LIMIT_MS, type ScriptEnd, type ScriptJob, type ScriptWires } from '../runner/httpScript'
import type { FromScriptWorker, ToScriptWorker } from '../runner/httpScriptWorker'

/** Where a run's scripts work: one place for all the scripts of a run, let go at its end. */
export interface ScriptPlace {
  run: (job: ScriptJob, wires: ScriptWires, stop: AbortSignal) => Promise<ScriptEnd>
  close: () => void
}
export type ScriptPlaces = () => ScriptPlace

/** The scripts right here (the tests: no processes there). */
export const scriptsHere: ScriptPlaces = () => ({ run: (job, wires) => runHttpScript(job, wires), close: () => undefined })

/** The longest a run's scripts live, all their waiting counted. */
const RUN_LIMIT_SEC = 4 * 3600
type Gone = { ok: boolean; error?: string }
/** The script working now. */
interface Now {
  n: number
  wires: ScriptWires
  end: (e: ScriptEnd) => void
  /** Requests it waits for: its own time does not go. */
  asks: number
  clock?: NodeJS.Timeout
}

/** The scripts in a process of their own, started with a run's first script (`script` — the worker's file). */
export function scriptsApart(script: () => string): ScriptPlaces {
  const procs = new ProcessSupervisor<Gone>({ script, serviceName: 'Qvarch HTTP Script', memoryMb: 512, failure: (error) => ({ ok: false, error }), stop: { kind: 'kill' }, restart: 'kill' })
  let places = 0
  return () => {
    const id = `http-script-${++places}`
    let n = 0
    let now: Now | undefined
    const post = (m: ToScriptWorker) => procs.processOf(id)?.postMessage(m)
    const finish = (e: ScriptEnd) => {
      const was = now
      now = undefined
      clearTimeout(was?.clock)
      was?.end(e)
    }
    const lost = (error: string) => finish({ ok: false, error, vars: {}, tests: [] })
    const tick = () => {
      clearTimeout(now?.clock)
      if (now && !now.asks) now.clock = setTimeout(() => procs.stop(id, `Скрипт работал дольше ${SCRIPT_LIMIT_MS / 1000} с и остановлен`), SCRIPT_LIMIT_MS + 1000)
    }
    const HEARD: { [T in FromScriptWorker['type']]: (m: Extract<FromScriptWorker, { type: T }>, by: Now) => void } = {
      log: (m, by) => by.wires.log(m.line),
      end: (m) => finish(m.end),
      ask: (m, by) => {
        by.asks++
        tick()
        const answer = (a: Omit<Extract<ToScriptWorker, { type: 'answer' }>, 'type' | 'id'>) => {
          by.asks--
          post({ type: 'answer', id: m.id, ...a })
          tick()
        }
        by.wires.ask(m.ask, m.vars).then((got) => answer({ answer: got }), (e: unknown) => answer({ error: e instanceof Error ? e.message : String(e) }))
      },
    }
    const onMessage = (raw: unknown) => {
      const m = raw as FromScriptWorker
      if (now && m.n === now.n) (HEARD[m.type] as (m: FromScriptWorker, by: Now) => void)(m, now)
    }
    return {
      run: (job, wires, stop) =>
        new Promise((resolve) => {
          const onStop = () => procs.stop(id, 'Прервано')
          stop.addEventListener('abort', onStop, { once: true })
          now = { n: ++n, wires, asks: 0, end: (e) => (stop.removeEventListener('abort', onStop), resolve(e)) }
          const message: ToScriptWorker = { type: 'script', n, job }
          if (procs.has(id)) post(message)
          else
            void procs
              .start(id, { job: message, timeoutSec: RUN_LIMIT_SEC, timeoutError: 'Скрипты прогона работали слишком долго', onMessage, exitError: () => 'Процесс скриптов завершился — возможно, не хватило памяти (предел 512 МБ)' })
              .then((gone) => lost(gone.error ?? 'Прервано'))
          tick()
          if (stop.aborted) onStop()
        }),
      close: () => procs.stop(id, 'Готово'),
    }
  }
}
