/** The lines of a recorded scenario: its actions, quoting and indenting what a check puts around them. */

/** A check's code, or why it cannot be put (said to the person). */
export type Wrapped = { code: string } | { error: string }

export const NO_ACTIONS = 'В сценарии нет действий — сначала запишите их (кнопка «Записать»)'

export const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`

export const indent = (ls: string[]) => ls.map((l) => (l.trim() ? `  ${l}` : l))

/**
 * A line that does something on the page (not the window's size, not the first opening, not a comment): the page's
 * own call, a check, or an act on a locator however it is held (a variable, a function of the scenario).
 */
const LOCATOR_ACT = /^\s*await\s+(?!qa\.|step\()\S.*\.(click|dblclick|press|pressSequentially|fill|type|check|uncheck|selectOption|setInputFiles|hover|tap)\(/
export const isAction = (l: string) => (/^\s*await\s+(page\.|expect\()/.test(l) || LOCATOR_ACT.test(l)) && !/page\.(setViewportSize|goto)\(/.test(l)
// (qa.window — the window line, not an action)
export const lastAction = (lines: string[]) => {
  for (let i = lines.length - 1; i >= 0; i--) if (isAction(lines[i]) && !/^\s*await\s+expect\(/.test(lines[i])) return i
  return -1
}

/**
 * Lines put after the scenario's actions: before its closing `return …` (a statement of the top level, at the
 * code's end) — after it they would never run; none — at the end.
 */
export function beforeReturn(code: string, added: string): string {
  const lines = code.replace(/\s+$/, '').split('\n')
  let at = -1
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^return\b/.test(lines[i])) {
      at = i
      break
    }
    // (a line of the top level that is no part of a return: the return is not the last statement)
    if (/^\S/.test(lines[i]) && !/^[)}\]]/.test(lines[i])) break
  }
  return at < 0 ? [...lines, added].join('\n') : [...lines.slice(0, at), added, ...lines.slice(at)].join('\n')
}
