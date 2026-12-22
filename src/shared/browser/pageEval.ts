/**
 * An agent's script for a page: its syntax checked before it goes (parsed, never run here), wrapped so that what it
 * throws comes back as words (a browser says only «Script failed to execute»), its value made text on the page (a
 * DOM node or a cycle cannot be sent back as it is).
 */

/** What the wrapped script answers: its value as text (none — it returned nothing) or what it threw. */
export type PageEvalOut = { s?: string } | { e: string }

const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (body: string) => unknown

/** Its syntax error in words; none — it parses. */
export function pageEvalSyntaxError(js: string): string | undefined {
  try {
    new AsyncFunction(js)
    return undefined
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

/** The script as an async function's body, its value and its error caught (a line break: it may end in a // comment). */
export const pageEvalCode = (js: string): string =>
  `(async () => { try { const v = await (async () => {\n${js}\n})(); return { s: v === undefined ? undefined : typeof v === 'string' ? v : (() => { try { return JSON.stringify(v, null, 1) ?? String(v) } catch { return String(v) } })() } } catch (e) { return { e: String((e && e.stack) || e) } } })()`

/** The answer said: its value, or what it threw. */
export function pageEvalText(out: PageEvalOut): string {
  if ('e' in out) throw new Error(`Скрипт упал: ${out.e}`)
  return out.s === undefined ? 'Выполнено (ничего не вернуло)' : out.s
}
