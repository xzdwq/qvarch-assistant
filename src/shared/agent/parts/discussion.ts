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

/** The discussion said: its summary, the latest messages before the question that fit its share; how many were left out. */
export function talkOf(p: PackInput): { text: string; omitted: number } {
  const talkMax = Math.floor(p.budget * TALK_SHARE)
  const before = p.messages.slice(0, p.question)
  const asked = p.messages[p.question]
  const kept: string[] = []
  let size = (asked ? asked.name.length + 2 + messageWords(asked).length : 0) + (p.summary?.length ?? 0)
  for (let i = before.length - 1; i >= 0; i--) {
    const l = line(before[i], p.access !== 'none')
    if (size + l.length > talkMax) break
    kept.unshift(l)
    size += l.length
  }
  const omitted = before.length - kept.length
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
