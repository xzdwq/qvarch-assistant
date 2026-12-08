import { frontRange } from '../../../shared/notebook/noteEmbed'

/**
 * A note's tags, as Obsidian writes them: `#тег` in the text (`#работа/релиз` — nested; found by `#работа` too) and
 * `tags:` in the front matter; a number is a tag too (`#1`). Not a tag: a heading's `# `, a `#` after a word (`C#`),
 * a place in a link (`[[A#раздел]]`, `https://x#a`), anything in `code`, a value in quotes or after `=` (`fill="#93c5fd"`).
 */

export interface NoteTag {
  /** The key: lower case. */
  name: string
  label: string
  line: number
}

const TAG = /(?<![\p{L}\p{N}_/&#\\"'=])#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/gu
/** A tag being typed at a line's end: `#` (not after a word) and its first characters — [1]. */
export const TAG_TYPED = /(?<![\p{L}\p{N}_/&#\\"'=])#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)$/u
/** What a tag's name goes on with (the rest of it, as typed). */
export const TAG_REST = /^[\p{L}\p{N}_\-/]*$/u
/** A tag's name cleaned: no trailing `/` `-` (a number is a tag too: `#1`, `#2026`). */
function clean(raw: string): string | undefined {
  const t = raw.replace(/[/-]+$/, '').replace(/^#/, '').trim()
  return t || undefined
}
/** A text's links and code blanked (their `#` are not tags) — its lines kept. */
const blanked = (text: string) =>
  text.replace(/`[^`\n]*`|\[\[[^\]\n]*\]\]|\]\([^)\n]*\)|[a-z][\w+.-]*:\/\/[^\s)]+/gi, (m) => ' '.repeat(m.length))

/** The front matter's tags: `tags: [a, b]`, `tags: a, b`, or a list under `tags:`. */
function frontTags(lines: readonly string[]): Array<{ raw: string; line: number }> {
  const front = frontRange(lines.join('\n'))
  if (!front) return []
  const end = front.to - 1
  const out: Array<{ raw: string; line: number }> = []
  for (let i = front.from + 1; i < end; i++) {
    const m = /^tags?\s*:\s*(.*)$/i.exec(lines[i])
    if (!m) continue
    const inline = m[1].replace(/^\[|\]$/g, '').trim()
    if (inline) for (const t of inline.split(/[,\s]+/)) out.push({ raw: t.replace(/^["']|["']$/g, ''), line: i })
    for (let j = i + 1; j < end && /^\s*-\s+/.test(lines[j]); j++) out.push({ raw: lines[j].replace(/^\s*-\s+/, '').replace(/^["']|["']$/g, ''), line: j })
  }
  return out
}

/** The tags of a note's head (the tree shows them under its name): its properties' `tags:` and its first line's after them. */
export function headTags(text: string): string[] {
  const lines = text.split('\n')
  const front = frontRange(text)
  const head = front ? [...lines.slice(0, front.to), lines[front.to] ?? ''] : [lines[0] ?? '']
  return tagsIn(head.join('\n')).map((t) => t.label)
}

/** Where a line's tags are (the editor draws each as a chip): the `#`'s place, the tag's length with it, its name. */
export function tagSpans(line: string): Array<{ at: number; len: number; name: string }> {
  const out: Array<{ at: number; len: number; name: string }> = []
  for (const m of blanked(line).matchAll(TAG)) {
    const label = clean(m[1])
    if (label) out.push({ at: m.index ?? 0, len: label.length + 1, name: label.toLowerCase() })
  }
  return out
}

/** The note's tags, each once (its first place). */
export function tagsIn(text: string): NoteTag[] {
  const lines = text.split('\n')
  const found = frontTags(lines)
  blanked(text)
    .split('\n')
    .forEach((l, line) => {
      for (const m of l.matchAll(TAG)) found.push({ raw: m[1], line })
    })
  const out: NoteTag[] = []
  const seen = new Set<string>()
  for (const f of found) {
    const label = clean(f.raw)
    const name = label?.toLowerCase()
    if (!label || !name || seen.has(name)) continue
    seen.add(name)
    out.push({ name, label, line: f.line })
  }
  return out
}
