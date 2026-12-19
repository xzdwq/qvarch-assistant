/** How much of a tool's result the model reads at once (characters). */
export const RESULT_MAX = 30_000
/** A cut moves back to a line's end when one is this close to the limit (its share). */
const LINE_SNAP = 0.1

/**
 * A part of a long text, from `offset`: at most `limit` characters (cut on a line's end near the limit), with where
 * the rest begins — the agent asks for it by `offset`. A short text — as it is.
 */
export function clipText(text: string, offset = 0, limit = RESULT_MAX): string {
  if (offset >= text.length && offset > 0) return `…конец текста (всего ${text.length} символов)`
  if (offset === 0 && text.length <= limit) return text
  let end = Math.min(text.length, offset + limit)
  if (end < text.length) {
    const nl = text.lastIndexOf('\n', end - 1)
    if (nl >= offset && end - (nl + 1) <= limit * LINE_SNAP) end = nl + 1
  }
  const part = text.slice(offset, end)
  return end < text.length ? `${part}…обрезано: показано ${offset}–${end} из ${text.length} символов, дальше — offset=${end}` : part
}
