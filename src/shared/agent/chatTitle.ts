import { CHAT_TITLE } from '../transport/chat'

/**
 * A chat named by its AI: one left with the name it was made with gets one after the first answer — the agent's own
 * model asked once, no tools, for a few words of what the talk is about.
 */

/** The name a chat of the agent panel is made with. */
export const NEW_CHAT_TITLE = 'Новый чат'
/** The names a chat is made with (not chosen by anyone yet). */
const MADE_WITH: readonly string[] = [NEW_CHAT_TITLE, CHAT_TITLE]
/** Longest a name the AI gives is kept. */
export const AI_TITLE_MAX = 60

/** The chat still has the name it was made with (or none): its AI may name it. */
export const wantsTitle = (title: string): boolean => !title.trim() || MADE_WITH.includes(title.trim())

export const TITLE_SYSTEM = 'Ты придумываешь короткое название чата по его началу. Отвечай только названием: одно подходящее по смыслу эмодзи, пробел и 2–5 слов, без кавычек и точки в конце.'
/** What the model is asked (the question and the answer cut: a name needs only the gist). */
export const titlePrompt = (question: string, answer: string): string => `Вопрос:\n${question.slice(0, 1500)}\n\nОтвет:\n${answer.slice(0, 1500)}\n\nНазвание чата:`

/** The model's words as a name: one line, no quotes, no closing dot, cut to fit ('' — none given). */
export function cleanTitle(raw: string): string {
  const line =
    raw
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? ''
  const bare = line
    .replace(/^(название( чата)?\s*:\s*)/i, '')
    .replace(/[.。]+$/, '')
    .replace(/^[«"'`*]+|[»"'`*]+$/g, '')
    .replace(/[.。]+$/, '')
    .trim()
  return bare.length > AI_TITLE_MAX ? `${bare.slice(0, AI_TITLE_MAX - 1).trimEnd()}…` : bare
}

const QUESTION_WORDS = 6
/** A name from the question itself (no model to ask, or it said nothing): its first words, mentions and links left out. */
export function questionTitle(question: string): string {
  const words = question
    .replace(/\[\[([^\]|#]+)[^\]]*\]\]/g, '$1')
    .replace(/(^|\s)@\S+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  return cleanTitle(words.slice(0, QUESTION_WORDS).join(' ').replace(/[,:;!?]+$/, ''))
}
