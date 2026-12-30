/**
 * A search of the knowledge base as an FTS5 query: its words (letters and digits, any script), each a prefix; a long
 * word without its last letters (Russian word forms: «расширения» finds «расширение»); joined by OR. Nothing else
 * of what was typed reaches FTS5 — no operators, no quotes, no columns.
 */

const WORD = /[\p{L}\p{N}]+/gu
/** A word this long and longer loses up to 2 last letters (at least 4 kept). */
const STEM_FROM = 5
const STEM_KEEP = 4
/** At most this many words of a query. */
const WORDS_MAX = 16

/** A word as its search prefix. */
function stem(word: string): string {
  if (word.length < STEM_FROM || !/^\p{L}+$/u.test(word)) return word
  return word.slice(0, Math.max(STEM_KEEP, word.length - 2))
}

/** A text as it is compared: lower case, ё as е. */
export const normal = (s: string): string => s.toLowerCase().replace(/ё/g, 'е')
/** The words of a text written with ё, with е instead: kept beside it, they are found however the query is typed. */
export const yoWords = (text: string): string => [...new Set((text.toLowerCase().match(WORD) ?? []).filter((w) => w.includes('ё')).map(normal))].join(' ')

/** A text's words, each as its search prefix, once. */
export const stemsOf = (q: string): string[] => [...new Set((normal(q).match(WORD) ?? []).map(stem))].slice(0, WORDS_MAX)

/** The FTS5 MATCH text for a query: any of its words, or every one (none — no words in it). */
export function kbMatch(q: string, words: 'any' | 'every' = 'any'): string | undefined {
  const stems = stemsOf(q)
  return stems.length ? stems.map((w) => `"${w}"*`).join(words === 'any' ? ' OR ' : ' AND ') : undefined
}
