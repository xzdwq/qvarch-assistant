/**
 * A search of the knowledge base as an FTS5 query: its words (letters and digits, any script), each a prefix; a long
 * word without its last letters (Russian word forms: «расширения» finds «расширение»); joined by OR. Nothing else
 * of what was typed reaches FTS5 — no operators, no quotes, no columns.
 */

const WORD = /[\p{L}\p{N}]+/gu
/** A word this long and longer loses up to 2 last letters (at least 4 kept). */
const STEM_FROM = 5
const STEM_KEEP = 4

/** A word as its search prefix. */
function stem(word: string): string {
  if (word.length < STEM_FROM || !/^\p{L}+$/u.test(word)) return word
  return word.slice(0, Math.max(STEM_KEEP, word.length - 2))
}

/** The FTS5 MATCH text for a query (none — no words in it). */
export function kbMatch(q: string): string | undefined {
  const words = [...new Set((q.toLowerCase().match(WORD) ?? []).map(stem))].slice(0, 16)
  return words.length ? words.map((w) => `"${w}"*`).join(' OR ') : undefined
}
