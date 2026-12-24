import { TALK_SHARE, type PackMessage } from './contextPack'

/**
 * A long discussion folded: its older part summed up by the model once (the summary kept and grown later), the latest
 * messages and the question given whole. Only when the history takes most of the discussion's share of the budget.
 */

/** The latest messages before the question always given whole. */
export const COMPACT_KEEP_RECENT = 12
/** Folded when the history not yet summed up takes more than this share of the discussion's budget. */
const COMPACT_FROM = 0.7
/**
 * …and when its older part (what the summary would take in) is this share of it at least: long latest messages alone
 * fill the budget, and a call of the model each turn for a message or two would gain nothing.
 */
const COMPACT_WORTH = 0.3

const sizeOf = (m: PackMessage) => m.name.length + m.text.length + (m.attach?.length ?? 0) + 4

/**
 * What to sum up and what to give whole — or nothing to do (the history is short, or all of its older part is summed
 * up already). `summaryUpto` — the seq of the last message the kept summary covers.
 */
export function compactSplit(messages: readonly PackMessage[], question: number, budget: number, summaryUpto?: number): { summarize: PackMessage[]; keep: PackMessage[] } | undefined {
  const before = messages.slice(0, question)
  const fresh = (m: PackMessage) => summaryUpto === undefined || (m.seq ?? Infinity) > summaryUpto
  const share = budget * TALK_SHARE
  const sizeOfAll = (list: PackMessage[]) => list.reduce((n, m) => n + sizeOf(m), 0)
  if (sizeOfAll(before.filter(fresh)) <= share * COMPACT_FROM) return undefined
  const cut = Math.max(0, before.length - COMPACT_KEEP_RECENT)
  const summarize = before.slice(0, cut).filter(fresh)
  if (!summarize.length || sizeOfAll(summarize) < share * COMPACT_WORTH) return undefined
  return { summarize, keep: messages.slice(cut, question + 1) }
}

/** How many discussions' summaries are kept (the ones touched longest ago dropped first). */
export const SUMMARIES_KEPT = 300

/**
 * The summaries kept to `max`: the most recently written stay (`at` — when; none — an old file's, oldest of all).
 * Within the limit — the same object.
 */
export function keepRecentSummaries<T extends { at?: number }>(all: Record<string, T>, max = SUMMARIES_KEPT): Record<string, T> {
  const keys = Object.keys(all)
  if (keys.length <= max) return all
  const recent = keys.sort((a, b) => (all[b].at ?? 0) - (all[a].at ?? 0)).slice(0, max)
  return Object.fromEntries(recent.map((k) => [k, all[k]]))
}

/** The headings the summary keeps (the model fills each). */
const SUMMARY_HEADINGS = ['Цель', 'Ограничения', 'Сделано', 'В работе', 'Решения', 'Дальше', 'Затронутые документы и ссылки'] as const

/** What the model is asked to fold the part into (the summary so far grown by it). */
export function summaryPrompt(prev: string | undefined, part: readonly PackMessage[]): string {
  const talk = part.map((m) => `${m.name}: ${m.text}${m.attach ? `\n  ${m.attach}` : ''}`).join('\n')
  return [
    'Сожми историю обсуждения в сводку для продолжения работы. Пиши по-русски, кратко, только факты; имена, пути, адреса, ключи задач и аргументы вызовов инструментов — дословно.',
    `Разделы сводки (каждый — заголовок «## …»; пусто — «—»):\n${SUMMARY_HEADINGS.map((h) => `- ${h}`).join('\n')}`,
    prev ? `Сводка до этого (дополни её, не теряя важного):\n${prev}` : '',
    `Новая часть обсуждения:\n${talk}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}
