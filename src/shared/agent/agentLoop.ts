/**
 * An agent's turn over any model: the model answers — words, or tools to call; the tools called, their results told
 * back; again, until it answers in words (or the steps run out). Each provider's conversation keeps its own history in
 * its own format (a ModelSession): the loop never translates messages.
 */

/** A tool as a model is told of it. */
export interface ToolSpec {
  name: string
  description: string
  /** JSON Schema of its arguments. */
  schema: Record<string, unknown>
}
/** A tool the model asked for. */
export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
}
export interface ToolResult {
  id: string
  text: string
  error?: boolean
}
/** What a model said in one step: its words and the tools it calls (none — it is done). */
export interface ModelStep {
  text: string
  /** Its reasoning before them (none — it did not reason, or its provider does not say). */
  thought?: string
  calls: ToolCall[]
  /** It stopped by itself before answering (refused, cut off): the turn ends with this said. */
  stopped?: string
}
/** One provider's conversation: a step asked, tools' results told back. */
export interface ModelSession {
  step(signal: AbortSignal): Promise<ModelStep>
  answer(results: ToolResult[]): void
  /** The tools of the next step (a session that takes none — keeps the ones it was made with). */
  useTools?(tools: ToolSpec[]): void
}

/** What the agent did in a turn, line by line (shown folded under its answer). */
export interface TraceLine {
  tool: string
  /** Its arguments in short. */
  args: string
  ok: boolean
  /** Its result in short. */
  result: string
}
export interface TurnResult {
  text: string
  trace: TraceLine[]
  /** The turn ended before the model was done (the steps ran out, it refused). */
  note?: string
}

/** What a turn stopped by the person says of itself. */
export const STOPPED = 'Остановлено'

export const MAX_STEPS = 24
const SHORT = 160
const short = (s: string) => (s.length > SHORT ? `${s.slice(0, SHORT)}…` : s)

/** A step of the model as the turn's trajectory takes it: its words, how many tools it called, how long it thought. */
export interface ModelTrace {
  text: string
  thought?: string
  calls: number
  ms: number
}

/** A promise given up on when the signal stops it (what it was doing goes on unheard; its result is dropped). */
export function untilAborted<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new Error(STOPPED))
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error(STOPPED))
    signal.addEventListener('abort', stop, { once: true })
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

export async function runAgentLoop(o: {
  session: ModelSession
  callTool: (c: ToolCall) => Promise<string>
  signal: AbortSignal
  maxSteps?: number
  onTrace?: (t: TraceLine) => void
  onModel?: (m: ModelTrace) => void
  /** What is new since the last step (where the person is now, what they wrote meanwhile): told with the results. */
  beforeAnswer?: () => Promise<string | undefined>
  /** The tools of each step (where the person is, the areas the agent loaded): none — the session's own. */
  toolsNow?: () => ToolSpec[]
}): Promise<TurnResult> {
  const trace: TraceLine[] = []
  let said = ''
  for (let i = 0; i < (o.maxSteps ?? MAX_STEPS); i++) {
    if (o.signal.aborted) return { text: said, trace, note: STOPPED }
    const t0 = Date.now()
    if (o.toolsNow) o.session.useTools?.(o.toolsNow())
    let step: ModelStep
    try {
      step = await o.session.step(o.signal)
    } catch (e) {
      // (stopped while the model thought: what it had said before stays)
      if (o.signal.aborted) return { text: said, trace, note: STOPPED }
      throw e
    }
    o.onModel?.({ text: step.text.trim(), ...(step.thought ? { thought: step.thought } : {}), calls: step.calls.length, ms: Date.now() - t0 })
    if (step.text.trim()) said = step.text.trim()
    if (step.stopped) return { text: said, trace, note: step.stopped }
    if (!step.calls.length) return { text: said, trace }
    const results: ToolResult[] = []
    // (one after another: tools change notes, the order the model asked in is kept)
    for (const c of step.calls) {
      // (stopped: the calls left are not made, the one going on is not waited for)
      if (o.signal.aborted) return { text: said, trace, note: STOPPED }
      let text: string
      let ok = true
      try {
        text = await untilAborted(o.callTool(c), o.signal)
      } catch (e) {
        if (o.signal.aborted) return { text: said, trace, note: STOPPED }
        ok = false
        text = e instanceof Error ? e.message : String(e)
      }
      const line: TraceLine = { tool: c.name, args: short(JSON.stringify(c.input)), ok, result: short(text) }
      trace.push(line)
      o.onTrace?.(line)
      results.push({ id: c.id, text, ...(ok ? {} : { error: true }) })
    }
    const news = await o.beforeAnswer?.()
    const last = results.at(-1)
    if (news && last) last.text = `${last.text}\n\n${news}`
    o.session.answer(results)
  }
  return { text: said, trace, note: `Остановлено после ${o.maxSteps ?? MAX_STEPS} шагов` }
}
