import { approvalSummary, type ApprovalAnswer, type ApprovalRequest } from '../../shared/agent/approval'
import { riskOf } from '../../shared/agent/toolPolicy'
import type { McpTool } from '../mcp'

/** How a turn asks its owner about a risky step, and takes its card away (the turn stopped). */
export interface ApprovalAsk {
  turn: string
  room: string
  agentName: string
  signal: AbortSignal
  ask: (r: ApprovalRequest) => Promise<ApprovalAnswer>
  drop: (turn: string) => void
  /** False — a turn whose risky steps are not its caller's to allow (another person called it): refused unasked. */
  mayAsk?: boolean
}

/**
 * A turn's tools, a risky call waiting for its owner's yes in the tool itself — whatever loop calls it (ours, Claude
 * Code's through MCP, a harness's). «To the end of the turn» — the next risky ones of the turn go unasked.
 */
export function withApproval(tools: readonly McpTool[], o: ApprovalAsk): McpTool[] {
  let turnAllowed = false
  const stopped = () => new Error('Остановлено')
  /** The owner's answer, or the turn stopped meanwhile (the card taken away). */
  function answerOf(r: ApprovalRequest): Promise<ApprovalAnswer> {
    if (o.signal.aborted) return Promise.reject(stopped())
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        o.drop(o.turn)
        reject(stopped())
      }
      o.signal.addEventListener('abort', onAbort, { once: true })
      o.ask(r).then(
        (a) => (o.signal.removeEventListener('abort', onAbort), resolve(a)),
        // (no answer — the window gone, the time out: the card taken away, the step not done)
        (e: unknown) => (o.signal.removeEventListener('abort', onAbort), o.drop(o.turn), reject(e instanceof Error ? e : new Error(String(e)))),
      )
    })
  }
  return tools.map((t) => ({
    ...t,
    run: async (args: Record<string, unknown>) => {
      if (turnAllowed) return t.run(args)
      // (a risk known at once is not awaited: the card is up in the same tick the call came)
      const risk = riskOf(t, t.access, args)
      if ((risk instanceof Promise ? await risk : risk) !== 'risky') return t.run(args)
      if (o.mayAsk === false) throw new Error('Этот шаг требует подтверждения владельца, а в этом ходе спросить его нельзя (ход вызвал другой человек). Не выполняй его — предложи владельцу сделать это самому.')
      const a = await answerOf({ id: crypto.randomUUID(), turn: o.turn, room: o.room, agentName: o.agentName, tool: t.name, summary: approvalSummary(t.name, args) })
      switch (a) {
        case 'allow':
          return t.run(args)
        case 'allow-turn':
          turnAllowed = true
          return t.run(args)
        case 'deny':
          throw new Error('Отклонено пользователем: этот шаг не выполнен. Не повторяй его — спроси, как поступить, или сделай иначе.')
        case 'gone':
          throw stopped()
        default: {
          const never: never = a
          throw new Error(`Нет ответа ${String(never)}`)
        }
      }
    },
  }))
}
