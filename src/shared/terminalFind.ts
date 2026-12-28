import { shortcutLetter } from './browser/shortcutKey'

/** The search in the terminals' output: what is searched, what was found, its words and its key. */
export interface TermFindQuery {
  text: string
  matchCase: boolean
  regex: boolean
}
/** What a terminal found: how many, and which of them is the current one (from the top, from 0; -1 — none of the counted). */
export interface TermFound {
  index: number
  count: number
}
export const NOTHING_FOUND: Readonly<TermFound> = { index: -1, count: 0 }

/** So many matches are marked and counted at most (more — «1000+»). */
export const FIND_LIMIT = 1000

/** Why a query cannot be searched (a broken expression, one that matches nothing at all); undefined — it can. */
export function findProblem(q: TermFindQuery): string | undefined {
  if (!q.regex || !q.text) return undefined
  try {
    return new RegExp(q.text).test('') ? 'Выражение совпадает с пустой строкой' : undefined
  } catch {
    return 'Ошибка в регулярном выражении'
  }
}

/** The count beside the text: «3 / 17», only the count when the current one is not among the counted. */
export function foundLabel(q: TermFindQuery, found: TermFound): string {
  if (!q.text) return ''
  if (findProblem(q)) return 'ошибка'
  if (!found.count) return 'нет совпадений'
  const count = found.count >= FIND_LIMIT ? `${FIND_LIMIT}+` : `${found.count}`
  return found.index < 0 ? count : `${found.index + 1} / ${count}`
}

/** The selection as what to search: one line of it (several — nothing), escaped when expressions are searched. */
export function textToFind(selection: string, regex: boolean): string {
  const text = selection.trim()
  if (!text || /[\r\n]/.test(text)) return ''
  return regex ? text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : text
}

/** A key pressed (the part of a KeyboardEvent read here). */
interface PressedKey {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}
/**
 * The key that opens the search: Ctrl+F, in any layout. A full-screen program (vim, less) pages by it — typed into
 * one it stays the program's; Ctrl+Shift+F is the search's everywhere.
 */
export function isFindKey(e: PressedKey, inFullScreenProgram: boolean): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || shortcutLetter(e.key, e.code) !== 'f') return false
  return e.shiftKey || !inFullScreenProgram
}
