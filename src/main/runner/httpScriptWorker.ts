import { runHttpScript, type ScriptAnswer, type ScriptAsk, type ScriptEnd, type ScriptJob } from './httpScript'

/**
 * The HTTP section's scripts in a process of their own: one that never ends is stopped with it, the app goes on.
 * One script at a time; what it asks for (a request, a pause) is answered by the app.
 */
export type ToScriptWorker = { type: 'script'; n: number; job: ScriptJob } | { type: 'answer'; id: number; answer?: ScriptAnswer; error?: string }
export type FromScriptWorker = { type: 'log'; n: number; line: string } | { type: 'ask'; n: number; id: number; ask: ScriptAsk; vars: Record<string, string> } | { type: 'end'; n: number; end: ScriptEnd }

const port = process.parentPort
const say = (m: FromScriptWorker) => port.postMessage(m)
const waiting = new Map<number, { ok: (a: ScriptAnswer) => void; no: (e: Error) => void }>()
let asks = 0

port.on('message', (e: { data: ToScriptWorker }) => {
  const m = e.data
  switch (m.type) {
    case 'script':
      return void run(m.n, m.job)
    case 'answer': {
      const w = waiting.get(m.id)
      waiting.delete(m.id)
      return m.answer ? w?.ok(m.answer) : w?.no(new Error(m.error ?? 'Нет ответа'))
    }
  }
})

async function run(n: number, job: ScriptJob): Promise<void> {
  const end = await runHttpScript(job, {
    log: (line) => say({ type: 'log', n, line }),
    ask: (ask, vars) =>
      new Promise((ok, no) => {
        const id = ++asks
        waiting.set(id, { ok, no })
        say({ type: 'ask', n, id, ask, vars })
      }),
  })
  say({ type: 'end', n, end })
}
