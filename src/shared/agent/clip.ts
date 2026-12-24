/** How much of a tool's result the model reads at once (characters). */
export const RESULT_MAX = 30_000
/** A cut moves back to a line's end when one is this close to the limit (its share). */
const LINE_SNAP = 0.1

/** Where a part of at most `limit` characters from `offset` ends (on a line's end near the limit; always past `offset`). */
function partEnd(text: string, offset: number, limit: number): number {
  const end = Math.min(text.length, offset + limit)
  if (end === text.length) return end
  const nl = text.lastIndexOf('\n', end - 1)
  return nl >= offset && end - (nl + 1) <= limit * LINE_SNAP ? nl + 1 : end
}

/**
 * A part of a long text, from `offset`: at most `limit` characters (cut on a line's end near the limit), with where
 * the rest begins — the agent asks for it by `offset`. A short text — as it is.
 */
export function clipText(text: string, offset = 0, limit = RESULT_MAX): string {
  if (offset >= text.length && offset > 0) return `…конец текста (всего ${text.length} символов)`
  const end = partEnd(text, offset, limit)
  const part = text.slice(offset, end)
  return end < text.length ? `${part}…обрезано: показано ${offset}–${end} из ${text.length} символов, дальше — offset=${end}` : part
}

/**
 * A tool's answer as the loop gives it to the model. A tool that takes `offset` reads in parts itself: its part and
 * its «дальше» are given as they are (cut again, they would name a wrong place). Any other — its start, and that the
 * rest is not to be had by this call (never an `offset` it does not take).
 */
export function clipAnswer(text: string, schema: Record<string, unknown>): string {
  const args = schema.properties
  if (args && typeof args === 'object' && 'offset' in args) return text
  if (text.length <= RESULT_MAX) return text
  const end = partEnd(text, 0, RESULT_MAX)
  return `${text.slice(0, end)}…обрезано: показано начало, ${end} из ${text.length} символов; остальное этим вызовом не получить — сузь запрос`
}
