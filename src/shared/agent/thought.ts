import { isRecord } from '../guards'

/**
 * A model's reasoning in what a Chat Completions server sends: a field of the message (each server names it its own
 * way) or `<think>…</think>` before the answer (a local model with no parser on its server).
 */

/** The fields a reasoning comes in: they go back with the message as they came (some servers need them in a tool loop). */
export const THOUGHT_FIELDS = ['reasoning', 'reasoning_content', 'reasoning_details'] as const
type ThoughtField = (typeof THOUGHT_FIELDS)[number]

/** The reasoning of a message, or of a streamed piece of it ('' — none). */
export function thoughtOf(message: unknown): string {
  if (!isRecord(message)) return ''
  for (const k of ['reasoning', 'reasoning_content'] as const) {
    const v = message[k]
    if (typeof v === 'string' && v) return v
  }
  const details = Array.isArray(message.reasoning_details) ? message.reasoning_details : []
  return details.map((d) => (isRecord(d) ? (typeof d.text === 'string' ? d.text : typeof d.summary === 'string' ? d.summary : '') : '')).join('')
}
/** The reasoning fields of a message as they came. */
export function thoughtFields(message: object): Partial<Record<ThoughtField, unknown>> {
  const m = message as Record<string, unknown>
  return Object.fromEntries(THOUGHT_FIELDS.filter((k) => m[k] !== undefined && m[k] !== null).map((k) => [k, m[k]]))
}

/** An answer beginning with its reasoning in tags (never closed — cut off while reasoning: all of it is). */
const TAGGED = /^\s*<think>([\s\S]*?)(?:<\/think>\s*|$)/
/** The opening tag put by the model's template, so only the closing one comes — on a line of its own. */
const CLOSED_ONLY = /^([\s\S]*?)\n<\/think>[ \t]*(?:\n\s*|$)/

/** The reasoning written in the text itself taken out of it (none — the text as it is). */
export function splitThink(text: string): { thought: string; text: string } {
  const m = TAGGED.exec(text) ?? (text.includes('<think>') ? null : CLOSED_ONLY.exec(text))
  return m ? { thought: m[1].trim(), text: text.slice(m[0].length) } : { thought: '', text }
}

/** Joined parts of a reasoning (the empty ones left out). */
export const joinThoughts = (...parts: string[]): string =>
  parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join('\n\n')

/** The server refused the reasoning setting (not the key, the address, the limits). */
export const thinkRefused = (status: number, text: string): boolean => (status === 400 || status === 422) && /reason|think/i.test(text)
/** …because the model does not reason while it has tools. */
export const thinkWithToolsRefused = (status: number, text: string): boolean => thinkRefused(status, text) && /tool/i.test(text)

/** What is said under an answer when the ready setting did not pass. */
export const THINK_NOT_TAKEN = 'модель не приняла настройку рассуждений — ответила как умеет'
export const THINK_OR_TOOLS = 'модель не рассуждает вместе с инструментами — рассуждения выключены на этот ход'
