import { existingNote } from '../../shared/agent/notePaths'
import { filesOf, type VaultNode } from '../../shared/vault'

/** A note's path as every tool's schema says it (one wording: the model reads it the same everywhere). */
export const NOTE_PATH = { type: 'string', description: 'Путь заметки от корня блокнота: папка/Имя (как в строке «Документ (…)»); имя без папки — единственная заметка с таким именем' } as const
/** A tab of the built-in browser. */
export const TAB_ARG = { tabId: { type: 'string', description: 'Вкладка (browser_tabs); не задана — последняя, которую смотрел пользователь' } } as const
/** An element of a page. */
export const LOCATOR = { type: 'string', description: 'Локатор из page_look / page_read (page.getByRole(…), page.getByText(…), page.locator(css)…) или текст на странице' } as const
/** A long answer read in parts. */
export const OFFSET = { type: 'number', description: 'С какого места читать (длинный ответ — частями; ответ скажет, откуда дальше)' } as const

/** A tool's arguments read: a required text, an optional one, a note's path. */
export const str = (v: unknown, name: string, max = 500_000) => {
  if (typeof v !== 'string' || !v.length) throw new Error(`Нужен параметр ${name}`)
  return v.slice(0, max)
}
export const opt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
/** Where a long text's part begins (a reading tool's `offset`): none or nonsense — the start. */
export const offsetArg = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
/** A note that must be there, by the path (or the name) given: not found or ambiguous — said back to the agent. */
export const noteArg = (tree: () => VaultNode[], v: unknown): string => {
  const r = existingNote(str(v, 'path', 1000), filesOf(tree()))
  if ('error' in r) throw new Error(r.error)
  return r.path
}
