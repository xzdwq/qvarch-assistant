import { FENCE_OPEN, fenceLinesOf, findFenceClose } from './fenceLines'
import { maskHiddenColumns } from './hiddenColumns'

/**
 * A note cut for the knowledge base: by headings, each fenced block a piece of its own (its kind and name), a long
 * piece cut by lines. A piece is found by its words and read by its reference — the note's path and its lines.
 */
export interface KbChunk {
  /** The heading it is under ('' — before any). */
  heading: string
  /** A fenced block: its language as its kind ('code' — none), its `name=`. */
  block?: { kind: string; name?: string }
  /** 1-based, inclusive. */
  lineFrom: number
  lineTo: number
  text: string
}

/** A piece is at most this many characters (a longer one is cut by lines). */
export const KB_CHUNK_MAX = 1500

/** The blocks neither the knowledge base nor the AI reads in a note: conversations (their people's own words). */
export const PRIVATE_BLOCKS = ['chat', 'chatfeed'] as const
const isPrivate = (kind: string) => (PRIVATE_BLOCKS as readonly string[]).includes(kind)
/** A block whose info line hides values (`hide`, `hide=…`): its body is the owner's secret. */
const HIDE_MARK = /(?:^|\s)hide(?:=|\s|$)/
const HIDDEN = '[скрыто]'

/**
 * What stands for a closed block's body (none — the block is open to the knowledge base and the AI): a conversation,
 * or a block with hidden values (its body — never indexed or read here; the AI reads it masked through doc_read).
 */
function closedAs(openLine: string): string | undefined {
  const m = FENCE_OPEN.exec(openLine.trimStart())
  if (isPrivate((m?.[2] ?? '').toLowerCase())) return '[чат]'
  return HIDE_MARK.test(m?.[3] ?? '') ? HIDDEN : undefined
}

/** A note's text with its closed blocks' contents taken out (every line kept where it was: lines stay true). */
export function maskPrivateBlocks(text: string): string {
  const lines = maskHiddenColumns(text, HIDDEN).split('\n')
  for (const f of fenceLinesOf(lines)) {
    const mark = closedAs(lines[f.open])
    if (!mark) continue
    for (let i = f.open + 1; i < Math.min(f.close, lines.length); i++) lines[i] = i === f.open + 1 ? mark : ''
  }
  return lines.join('\n')
}

const HEADING =/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const NAME = /(?:^|\s)name=("[^"]*"|\S+)/

/** A fence's opening line as a block: its language, its name. */
function blockOf(line: string): KbChunk['block'] {
  const m = FENCE_OPEN.exec(line.trimStart())
  const kind = (m?.[2] ?? '').toLowerCase() || 'code'
  const name = NAME.exec(m?.[3] ?? '')?.[1]?.replace(/^"|"$/g, '')
  return name ? { kind, name } : { kind }
}

/** A text longer than a piece cut between its words; an unbroken run longer than one is data, not words: only its start is kept. */
function partsOf(text: string): string[] {
  const out: string[] = []
  let at = 0
  while (text.length - at > KB_CHUNK_MAX) {
    const space = text.slice(at, at + KB_CHUNK_MAX).search(/\s\S*$/)
    if (space > 0) {
      out.push(text.slice(at, at + space))
      at += space + 1
      continue
    }
    out.push(text.slice(at, at + KB_CHUNK_MAX))
    const next = text.slice(at + KB_CHUNK_MAX).search(/\s/)
    if (next < 0) return out
    at += KB_CHUNK_MAX + next + 1
  }
  return [...out, text.slice(at)]
}

/** Lines [from, to] (0-based) as pieces of at most KB_CHUNK_MAX (a single longer line — several pieces of that line). */
function piecesOf(lines: readonly string[], from: number, to: number, heading: string, block?: KbChunk['block']): KbChunk[] {
  const out: KbChunk[] = []
  let start = from
  let size = 0
  const flush = (end: number) => {
    const text = lines.slice(start, end + 1).join('\n')
    for (const part of partsOf(text)) if (part.trim()) out.push({ heading, ...(block ? { block } : {}), lineFrom: start + 1, lineTo: end + 1, text: part })
  }
  for (let i = from; i <= to; i++) {
    const add = lines[i].length + (i > start ? 1 : 0)
    if (i > start && size + add > KB_CHUNK_MAX) {
      flush(i - 1)
      start = i
      size = lines[i].length
    } else size += add
  }
  if (start <= to) flush(to)
  return out
}

/** A note's text as the knowledge base's pieces, in order (blank pieces skipped). */
export function chunksOf(text: string): KbChunk[] {
  const lines = maskHiddenColumns(text.replace(/\r\n/g, '\n'), HIDDEN).split('\n')
  const out: KbChunk[] = []
  let heading = ''
  let from = 0
  /** The plain lines [from, end) as pieces (trailing blank lines dropped). */
  const flushPlain = (end: number) => {
    let last = end - 1
    while (last >= from && !lines[last].trim()) last--
    while (from <= last && !lines[from].trim()) from++
    if (from <= last) out.push(...piecesOf(lines, from, last, heading))
  }
  for (let i = 0; i < lines.length; i++) {
    const h = HEADING.exec(lines[i])
    if (h) {
      flushPlain(i)
      heading = h[2]
      from = i
      continue
    }
    const f = FENCE_OPEN.exec(lines[i].trimStart())
    if (!f) continue
    flushPlain(i)
    const close = Math.min(findFenceClose(lines.map((l) => l.trimStart()), i + 1, f[1]), lines.length - 1)
    const block = blockOf(lines[i])
    if (!closedAs(lines[i])) out.push(...piecesOf(lines, i, close, heading, block))
    i = close
    from = close + 1
  }
  flushPlain(lines.length)
  return out
}

/** A piece's reference: `path#L10-L24`. */
export const kbRef = (path: string, lineFrom: number, lineTo: number): string => `${path}#L${lineFrom}${lineTo !== lineFrom ? `-L${lineTo}` : ''}`

/** A reference taken apart (the last `#L…` is the lines; a path may have # in it). */
export function parseKbRef(ref: string): { path: string; lineFrom?: number; lineTo?: number } {
  const m = /^(.*)#L(\d+)(?:-L?(\d+))?$/.exec(ref.trim())
  if (!m) return { path: ref.trim() }
  const lineFrom = Number(m[2])
  return { path: m[1], lineFrom, lineTo: m[3] ? Math.max(lineFrom, Number(m[3])) : lineFrom }
}
