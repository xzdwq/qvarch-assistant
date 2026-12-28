import { TALK_SHARE, type PackInput, type PackMessage } from '../contextPack'
import type { ContextPart } from '../spec/part'
import { parts, tag } from '../spec/text'

/** The discussion before the question — people and agents alike, «Name: text» — as many messages as fit. */

/** An earlier message is given up to this many characters (the question itself — whole). */
const MESSAGE_MAX = 4000
/** A message's words — or the reaction it is; its attachment and the reactions on it, a line each. */
const said = (m: PackMessage, text: string): string => {
  const words = m.reaction ? `[реакция «${m.reaction.emoji}» на сообщение перед этим]` : text
  return `${words}${m.attach ? `\n  ${m.attach}` : ''}${m.reactions ? `\n  реакции: ${m.reactions}` : ''}`
}
/** The message to answer: whole, however long. */
export const messageWords = (m: PackMessage): string => said(m, m.text)
/** An earlier message: a long one cut, and said so (with tools — where the whole of it is). */
function line(m: PackMessage, tools: boolean): string {
  const text = m.text.length > MESSAGE_MAX ? `${m.text.slice(0, MESSAGE_MAX)}…\n  [обрезано: показано ${MESSAGE_MAX} из ${m.text.length} символов${tools ? '; целиком — инструмент chat_history' : ''}]` : m.text
  return `${m.name}: ${said(m, text)}`
}

/** The newest of the messages (oldest first) that fit `room` characters, a line each; their size, how many were left out. */
function newestThatFit(messages: readonly PackMessage[], room: number, tools: boolean): { lines: string[]; size: number; omitted: number } {
  const lines: string[] = []
  let size = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    const l = line(messages[i], tools)
    if (size + l.length > room) break
    lines.unshift(l)
    size += l.length
  }
  return { lines, size, omitted: messages.length - lines.length }
}
/** At most this share of the discussion's size for what was written after the question (the rest — what was before it). */
const LATER_SHARE = 0.5
/** What was written after the question while it waited its turn (the agent's own answer to an earlier one among it): the newest that fit. */
export function laterOf(p: PackInput): { text: string; size: number } {
  const tools = p.access !== 'none'
  const { lines, size, omitted } = newestThatFit(p.messages.slice(p.question + 1), Math.floor(p.budget * TALK_SHARE * LATER_SHARE), tools)
  return { text: [...(omitted ? [`[…ещё ${omitted} сообщений сразу после вопроса${tools ? ' — инструмент chat_history' : ''}]`] : []), ...lines].join('\n'), size }
}

/** The discussion said: its summary, the latest messages before the question that fit its share; how many were left out. */
export function talkOf(p: PackInput): { text: string; omitted: number } {
  const talkMax = Math.floor(p.budget * TALK_SHARE)
  const before = p.messages.slice(0, p.question)
  const asked = p.messages[p.question]
  const taken = (asked ? asked.name.length + 2 + messageWords(asked).length : 0) + (p.summary?.length ?? 0) + laterOf(p).size
  const { lines: kept, omitted } = newestThatFit(before, talkMax - taken, p.access !== 'none')
  const text = parts(
    p.summary && tag('summary', `${p.summary}\n— дальше сообщения после неё —`),
    [...(omitted ? [`[…ещё ${omitted} сообщений раньше${p.access !== 'none' ? ' — инструмент chat_history' : ''}]`] : []), ...kept].join('\n'),
  )
  return { text, omitted }
}

export const part: ContextPart = {
  tag: 'discussion',
  inner: ['summary'],
  side: 'prompt',
  order: 50,
  say: ({ p }) => tag('discussion', talkOf(p).text),
}
