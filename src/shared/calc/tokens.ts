/** An example taken apart: its numbers however written, signs, names, brackets. */

export type TokenKind = 'num' | 'op' | 'name' | 'open' | 'close' | 'sep'
export interface Token {
  kind: TokenKind
  /** A number — as decimal.js reads it; a sign, a name — the one it is known by. */
  text: string
  /** Where it ends in the text. */
  end: number
}

/** A space thousands are set apart by (a plain one, a no-break one, a narrow one). */
const GAP = '[ \\u00a0\\u202f]'
/** 1 250,50 · 1,234.50 · 1,234,567 · 1250,5 · ,5 · 2e3 — and no digits right after it («1.2.3» is no number). */
const NUMBER = new RegExp(`(?:\\d{1,3}(?:${GAP}\\d{3})+(?!\\d)(?:[.,]\\d+)?|\\d{1,3}(?:,\\d{3})+\\.\\d+|\\d{1,3}(?:,\\d{3}){2,}|(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)(?:e[+-]?\\d+)?)(?![\\d.,]*\\d)`, 'iuy')
const RULES: ReadonlyArray<readonly [TokenKind, RegExp]> = [
  ['num', NUMBER],
  ['op', /\*\*|[+\-−–*×·/÷^%!°]|(?<=\s)[xх](?=\s)/iuy],
  ['name', /log(?:2|10)(?=\s*\()|√|\p{L}+/iuy],
  ['open', /\(/y],
  ['close', /\)/y],
  ['sep', /[,;]/y],
]
/** Signs written another way. */
const SAME = new Map([['−', '-'], ['–', '-'], ['×', '*'], ['·', '*'], ['x', '*'], ['х', '*'], ['÷', '/'], ['**', '^']])

/** A comma is the fraction's, or the thousands' — with a point after it, or several of them. */
function plainNumber(s: string): string {
  const n = s.replace(/[ \u00a0\u202f]/g, '')
  const commas = n.split(',').length - 1
  return commas > 1 || n.includes('.') ? n.replaceAll(',', '') : n.replace(',', '.')
}

/** The pieces of a text; something else in it — none. */
export function tokensOf(text: string): Token[] | undefined {
  const list: Token[] = []
  let at = 0
  while (at < text.length) {
    if (/\s/.test(text[at])) {
      at++
      continue
    }
    const found = RULES.flatMap(([kind, re]) => {
      re.lastIndex = at
      const m = re.exec(text)
      return m ? [{ kind, raw: m[0] }] : []
    })[0]
    if (!found) return undefined
    at += found.raw.length
    const low = found.raw.toLowerCase()
    list.push({ kind: found.kind, text: found.kind === 'num' ? plainNumber(low) : found.kind === 'op' ? (SAME.get(low) ?? low) : low, end: at })
  }
  return list
}
