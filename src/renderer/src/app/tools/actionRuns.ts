import type { ActionRun } from '@shared/actions/action'
import { answerLine, answerText } from '@shared/calc/calc'

export const runs: Record<string, ActionRun> = {
  /** The person's answer goes to the clipboard; the AI is only told it. */
  async count({ expression }, by) {
    const line = answerLine(String(expression))
    const answer = answerText(String(expression))
    if (answer === undefined) throw new Error(line)
    if (by === 'ai') return { said: line }
    await navigator.clipboard.writeText(answer)
    return { said: `Скопировано: ${answer}` }
  },
}
