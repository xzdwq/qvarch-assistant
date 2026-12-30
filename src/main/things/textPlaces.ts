import { kbRef } from '../../shared/notebook/kbChunks'
import { normal } from '../../shared/things/matchWords'
import type { KbHit } from '../vault/graphStore'

/** The places in a note's own text: the lines that have the words looked for. */

const SHOWN_MAX = 160
/** What is kept before the word in a long line. */
const BEFORE = 50
const WORD = /[\p{L}\p{N}]+/gu
/** A line's marks before its words: a list, a quote, a heading, a task's box. */
const MARKS = /^\s*(?:(?:[-*+>]|#{1,6}|\d+[.)])\s+)*(?:\[[ xX]\]\s+)?/

export interface TextPlace {
  ref: string
  snippet: string
}
interface Line {
  at: number
  text: string
  /** How many of the words it has, where the first one stands. */
  has: number
  from: number
}

function lineOf(text: string, at: number, stems: readonly string[]): Line {
  const words = [...normal(text).matchAll(WORD)]
  const found = stems.flatMap((s) => words.find((w) => w[0].startsWith(s))?.index ?? [])
  return { at, text, has: found.length, from: Math.min(...found) }
}
/** The line as it is shown: without its marks; a long one — what is around the word found. */
function shownPart({ text, from }: Line): string {
  const marks = MARKS.exec(text)?.[0].length ?? 0
  // (a word that is a mark itself, a number of a list, stays)
  const start = from < marks ? 0 : marks
  if (text.length - start <= SHOWN_MAX) return text.slice(start).trim()
  const near = from - start > BEFORE ? text.indexOf(' ', from - BEFORE) + 1 : start
  const cut = near > start && near <= from ? near : from - start > BEFORE ? from : start
  const part = text.slice(cut, cut + SHOWN_MAX).trim()
  return `${cut > start ? '…' : ''}${part}${cut + SHOWN_MAX < text.length ? '…' : ''}`
}

/** The lines of a note's pieces having the most of the words, in the order they stand (a piece found by its heading alone has none). */
export function placesIn(pieces: readonly KbHit[], stems: readonly string[]): TextPlace[] {
  const lines = new Map<number, Line & { path: string }>()
  for (const p of pieces) {
    p.text.split('\n').forEach((text, i) => {
      const line = lineOf(text, p.lineFrom + i, stems)
      // (a long line is in several pieces: once, by the best of them)
      if (line.has > (lines.get(line.at)?.has ?? 0)) lines.set(line.at, { ...line, path: p.path })
    })
  }
  const most = Math.max(0, ...[...lines.values()].map((l) => l.has))
  return [...lines.values()]
    .filter((l) => l.has === most)
    .sort((a, b) => a.at - b.at)
    .map((l) => ({ ref: kbRef(l.path, l.at, l.at), snippet: shownPart(l) }))
}
