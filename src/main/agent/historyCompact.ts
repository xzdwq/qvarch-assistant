import { join } from 'node:path'
import { readJsonFile, writeJsonAtomic } from '../fsAtomic'
import { compactSplit, summaryPrompt } from '../../shared/agent/compact'
import type { PackMessage } from '../../shared/agent/contextPack'
import type { ModelSession } from '../../shared/agent/agentLoop'

/** A room's summary for one agent: the text and the seq of the last message it covers. */
interface RoomSummary {
  upto: number
  text: string
}
/** The discussion as a turn gives it: its summary (if any) and the messages after it, the question's index in them. */
export interface CompactedTalk {
  messages: PackMessage[]
  question: number
  summary?: string
}

const SUMMARY_SYSTEM = 'Ты сжимаешь историю обсуждения для ИИ-помощника, который продолжит работу. Отвечай только сводкой.'

/**
 * Long discussions folded (data/agent-summaries.json): the older part summed up once by the agent's own model, the
 * summary grown as the talk goes on; the latest messages are always given whole. A summary that fails — the history
 * is given as before (cut by size), the turn goes on.
 */
export class HistoryCompact {
  private readonly file: string
  constructor(root: string) {
    this.file = join(root, 'agent-summaries.json')
  }

  /**
   * The discussion of a turn: folded when long (one call of the model, no tools), else as it is. `session` — a
   * model session of the agent's profile made with the given system and prompt.
   */
  async talk(key: string, messages: PackMessage[], question: number, budget: number, session: (system: string, prompt: string) => ModelSession, signal: AbortSignal): Promise<CompactedTalk> {
    const all = this.read()
    let kept = all[key]
    const split = compactSplit(messages, question, budget, kept?.upto)
    if (split) {
      try {
        const step = await session(SUMMARY_SYSTEM, summaryPrompt(kept?.text, split.summarize)).step(signal)
        const text = step.text.trim()
        const upto = split.summarize.at(-1)?.seq
        if (text && upto !== undefined) {
          kept = { upto, text }
          this.write({ ...this.read(), [key]: kept })
        }
      } catch (e) {
        if (signal.aborted) throw e
      }
    }
    if (!kept) return { messages, question }
    const after = messages.filter((m, i) => i === question || (m.seq ?? Infinity) > kept.upto)
    return { messages: after, question: after.indexOf(messages[question]), summary: kept.text }
  }

  private read(): Record<string, RoomSummary> {
    const d = readJsonFile<unknown>(this.file)
    return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, RoomSummary>) : {}
  }
  private write(d: Record<string, RoomSummary>): void {
    writeJsonAtomic(this.file, d, 2)
  }
}
