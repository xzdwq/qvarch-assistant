import { TALK_SHARE, type PackInput, type PackMessage } from '../contextPack'
import type { ContextPart } from '../spec/part'
import { parts, tag } from '../spec/text'

/** The discussion before the question — people and agents alike, «Name: text» — as many messages as fit. */

const MESSAGE_MAX = 4000
/** A message's words (a long one cut) — or the reaction it is; its attachment and the reactions on it, a line each. */
export const messageWords = (m: PackMessage): string => {
  const words = m.reaction ? `[реакция «${m.reaction.emoji}» на сообщение перед этим]` : m.text.length > MESSAGE_MAX ? `${m.text.slice(0, MESSAGE_MAX)}…` : m.text
  return `${words}${m.attach ? `\n  ${m.attach}` : ''}${m.reactions ? `\n  реакции: ${m.reactions}` : ''}`
}
const line = (m: PackMessage) => `${m.name}: ${messageWords(m)}`

/** The discussion said: its summary, the latest messages before the question that fit its share; how many were left out. */
export function talkOf(p: PackInput): { text: string; omitted: number } {
  const talkMax = Math.floor(p.budget * TALK_SHARE)
  const before = p.messages.slice(0, p.question)
  const asked = p.messages[p.question]
  const kept: string[] = []
  let size = (asked ? line(asked).length : 0) + (p.summary?.length ?? 0)
  for (let i = before.length - 1; i >= 0; i--) {
    const l = line(before[i])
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
