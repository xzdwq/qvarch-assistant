import { EditorSelection, type ChangeSpec, type EditorState, type TransactionSpec } from '@codemirror/state'
import { fenceLinesOf } from '../../domain/fence'

/**
 * The note's formatting as pure edits of the editor's state (the toolbar's and the keys'): a mark around the
 * selection put or taken away (bold, italic, strikethrough, inline code), the selected lines made a heading, a list,
 * a checklist, a quote — or back to plain text when they already are — the selection made a code block (or back),
 * and a link around the selection.
 */
export type FormatEdit = (s: EditorState) => TransactionSpec | undefined

/** The inline marks: the mark, and whether a run of its sign around the text means it is there. */
export const INLINE_MARKS = {
  bold: { mark: '**', has: (run: number) => run >= 2 },
  // (`*` inside `**` is bold's own: italic — an odd run, `*x*` or `***x***`)
  italic: { mark: '*', has: (run: number) => run % 2 === 1 },
  strike: { mark: '~~', has: (run: number) => run >= 2 },
  code: { mark: '`', has: (run: number) => run >= 1 },
} as const
export type InlineMark = keyof typeof INLINE_MARKS

/** How many of `ch` stand right before `pos` (dir -1) or from it on (dir 1). */
function runAt(s: EditorState, pos: number, ch: string, dir: 1 | -1): number {
  let n = 0
  while (true) {
    const at = dir < 0 ? pos - n - 1 : pos + n
    if (at < 0 || at >= s.doc.length || s.sliceDoc(at, at + 1) !== ch) return n
    n++
  }
}

/** How a mark stands on a piece of text: around it, the piece's own ends, or not there. */
type MarkPlace = 'around' | 'inside' | undefined
function markPlace(s: EditorState, from: number, to: number, kind: InlineMark): MarkPlace {
  const { mark, has } = INLINE_MARKS[kind]
  if (has(Math.min(runAt(s, from, mark[0], -1), runAt(s, to, mark[0], 1)))) return 'around'
  const text = s.sliceDoc(from, to)
  const inner = text.length >= 2 * mark.length && text.startsWith(mark) && text.endsWith(mark)
  return inner && has(Math.min(runOf(text, mark[0]), runOf([...text].reverse().join(''), mark[0]))) ? 'inside' : undefined
}
/** The changes putting a mark on a piece of text, or taking it away from where it stands. */
function markChanges(from: number, to: number, mark: string, place: MarkPlace): ChangeSpec[] {
  const m = mark.length
  switch (place) {
    case 'around':
      return [{ from: from - m, to: from }, { from: to, to: to + m }]
    case 'inside':
      return [{ from, to: from + m }, { from: to - m, to }]
    case undefined:
      return [{ from, insert: mark }, { from: to, insert: mark }]
  }
}
/** A line's own sign (indent, quote, list item, checkbox, heading) — a mark goes after it. */
const LINE_LEAD = /^\s*(?:>\s?|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+)*/
/** A selection over several lines as pieces of text a mark can stand on: a line each, without its sign and edge spaces. */
function markPieces(s: EditorState, from: number, to: number): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = []
  for (let no = s.doc.lineAt(from).number; no <= s.doc.lineAt(to).number; no++) {
    const l = s.doc.line(no)
    const lead = l.from + LINE_LEAD.exec(l.text)![0].length
    let a = Math.max(from, lead)
    let b = Math.min(to, l.to)
    while (a < b && /\s/.test(s.sliceDoc(a, a + 1))) a++
    while (b > a && /\s/.test(s.sliceDoc(b - 1, b))) b--
    if (a < b) out.push({ from: a, to: b })
  }
  return out
}

/**
 * A mark around each selection: put on; there already (around it, or the selection's own ends) — taken away. A
 * selection over several lines — a mark on each line's text (Markdown's marks do not cross paragraphs, list items).
 */
export function toggleMark(kind: InlineMark): FormatEdit {
  const { mark } = INLINE_MARKS[kind]
  const m = mark.length
  return (s) =>
    s.changeByRange((r) => {
      const pieces = s.doc.lineAt(r.from).number === s.doc.lineAt(r.to).number ? [] : markPieces(s, r.from, r.to)
      if (!pieces.length) {
        const place = markPlace(s, r.from, r.to, kind)
        const shift = place === 'around' ? -m : place === 'inside' ? 0 : m
        const end = place === 'inside' ? r.to - 2 * m : r.to + shift
        return { changes: markChanges(r.from, r.to, mark, place), range: EditorSelection.range(r.from + shift, end) }
      }
      const places = pieces.map((p) => markPlace(s, p.from, p.to, kind))
      const all = places.every(Boolean)
      const changes = s.changes(pieces.flatMap((p, i) => (all ? markChanges(p.from, p.to, mark, places[i]) : places[i] ? [] : markChanges(p.from, p.to, mark, undefined))))
      return { changes, range: EditorSelection.range(changes.mapPos(r.from, -1), changes.mapPos(r.to, 1)) }
    })
}
const runOf = (t: string, ch: string) => t.length - t.replace(new RegExp(`^\\${ch}+`), '').length

/** A selection's ends without the line breaks at its edges (lines picked with Shift+↓ end at the next line's start). */
function selectedSpan(s: EditorState): { from: number; to: number } {
  let { from, to } = s.selection.main
  while (to > from && s.doc.lineAt(to).from === to) to--
  while (from < to && s.doc.lineAt(from).to === from) from++
  return { from, to }
}

/** The lines a selection takes (an empty line kept only when it is the only one — the cursor's). */
function selectedLines(s: EditorState): Array<{ from: number; text: string }> {
  const r = selectedSpan(s)
  const a = s.doc.lineAt(r.from).number
  const b = s.doc.lineAt(r.to).number
  const all = Array.from({ length: b - a + 1 }, (_, i) => s.doc.line(a + i))
  const filled = all.filter((l) => l.text.trim())
  return (filled.length ? filled : all.slice(0, 1)).map((l) => ({ from: l.from, text: l.text }))
}
/** The changes made: a cursor put after what was inserted at it; a selection — over its lines whole (to press again). */
function linesEdit(s: EditorState, changes: ChangeSpec[]): TransactionSpec {
  const set = s.changes(changes)
  const r = s.selection.main
  const selection = r.empty ? EditorSelection.cursor(set.mapPos(r.head, 1)) : EditorSelection.range(set.mapPos(s.doc.lineAt(r.from).from, -1), set.mapPos(r.to, 1))
  return { changes: set, selection }
}

/** A list item's sign (with its checkbox), a quote's, a heading's — each with its indent. */
const LIST_SIGN = /^(\s*)(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/
const QUOTE_SIGN = /^(\s*)>\s?/
const HEADING_SIGN = /^(\s*)#{1,6}\s+/

/** The kinds of lines: how a line of the kind is known, and its sign (`n` — its number among the lines made). */
export const LINE_KINDS = {
  bullet: { is: /^\s*[-*+]\s+(?!\[[ xX]\])/, sign: () => '- ', strip: LIST_SIGN },
  ordered: { is: /^\s*\d+[.)]\s+/, sign: (n: number) => `${n}. `, strip: LIST_SIGN },
  task: { is: /^\s*[-*+]\s+\[[ xX]\]\s+/, sign: () => '- [ ] ', strip: LIST_SIGN },
  quote: { is: /^\s*>/, sign: () => '> ', strip: QUOTE_SIGN },
} as const
export type LineKind = keyof typeof LINE_KINDS

/** The selected lines made of a kind (another list's sign replaced); all of it already — its sign taken away. */
export function toggleLines(kind: LineKind): FormatEdit {
  const k = LINE_KINDS[kind]
  return (s) => {
    const lines = selectedLines(s)
    const all = lines.every((l) => k.is.test(l.text))
    const changes = lines.map((l, i): ChangeSpec => {
      const m = k.strip.exec(l.text)
      const indent = m?.[1] ?? /^\s*/.exec(l.text)![0]
      const cut = m ? m[0].length : indent.length
      return { from: l.from, to: l.from + cut, insert: all ? indent : `${indent}${k.sign(i + 1)}` }
    })
    return linesEdit(s, changes)
  }
}

/** The selected lines made a heading of a level (0 — plain text); all of them at that level already — plain text. */
export function setHeading(level: number): FormatEdit {
  return (s) => {
    const lines = selectedLines(s)
    const sign = '#'.repeat(level)
    const same = level > 0 && lines.every((l) => new RegExp(`^\\s*${sign}\\s`).test(l.text))
    const changes = lines.map((l): ChangeSpec => {
      const m = HEADING_SIGN.exec(l.text)
      return { from: l.from, to: l.from + (m ? m[0].length : 0), insert: same || !level ? (m?.[1] ?? '') : `${sign} ` }
    })
    return linesEdit(s, changes)
  }
}

/**
 * The selection made a code block, or back to text. In a code block already (a cursor or a selection touching one) —
 * its fences taken away. Else the selected text (whichever way it was selected) goes between fences on lines of its
 * own: the text before and after it on its lines stays there, on lines of their own (a fence inside the selection
 * makes it a block already — so blocks never nest); the cursor after the opening fence, for its language.
 * Nothing selected and no block around — nothing to do (undefined).
 */
export const toggleCodeBlock: FormatEdit = (s) => {
  const { from, to } = selectedSpan(s)
  const a = s.doc.lineAt(from)
  const b = s.doc.lineAt(to)
  const lines = s.doc.toString().split('\n')
  const touched = fenceLinesOf(lines).filter((f) => f.open + 1 <= b.number && f.close + 1 >= a.number)
  if (touched.length) return unfence(s, touched)
  if (from === to) return undefined
  const before = s.sliceDoc(a.from, from)
  const after = s.sliceDoc(to, b.to)
  // (the text around it keeps its words, without the spaces at the cut)
  const start = before.trim() ? a.from + before.trimEnd().length : a.from
  const end = after.trim() ? b.to - after.trimStart().length : b.to
  const body = s.sliceDoc(before.trim() ? from : a.from, after.trim() ? to : b.to)
  const indent = before.trim() ? '' : /^\s*/.exec(a.text)![0]
  const fence = `${indent}\`\`\``
  const head = `${before.trim() ? '\n' : ''}${fence}`
  const insert = `${head}\n${body}\n${fence}${after.trim() ? '\n' : ''}`
  return { changes: { from: start, to: end, insert }, selection: EditorSelection.cursor(start + head.length) }
}
/** Code blocks back to text: their fence lines taken away (an empty block — all of it), the selection kept on the text. */
function unfence(s: EditorState, fences: Array<{ open: number; close: number }>): TransactionSpec {
  const changes = fences.map(({ open, close }): ChangeSpec => {
    const o = s.doc.line(open + 1)
    if (close >= s.doc.lines) return { from: o.from, to: Math.min(o.to + 1, s.doc.length) }
    const c = s.doc.line(close + 1)
    if (close === open + 1) return { from: o.from, to: Math.min(c.to + 1, s.doc.length) }
    return [
      { from: o.from, to: o.to + 1 },
      { from: c.from - 1, to: c.to },
    ]
  })
  const set = s.changes(changes)
  const r = s.selection.main
  return { changes: set, selection: EditorSelection.range(set.mapPos(r.from, 1), set.mapPos(r.to, -1)) }
}

/** A web link around the selection: a selected address — its text to write; other text — its address to write (selected). */
export const linkEdit: FormatEdit = (s) => {
  const r = s.selection.main
  const text = s.sliceDoc(r.from, r.to)
  if (/^https?:\/\/\S+$/.test(text.trim())) {
    const ins = `[](${text.trim()})`
    return { changes: { from: r.from, to: r.to, insert: ins }, selection: EditorSelection.cursor(r.from + 1) }
  }
  const url = 'https://'
  const ins = `[${text}](${url})`
  const at = r.from + text.length + 3
  return { changes: { from: r.from, to: r.to, insert: ins }, selection: EditorSelection.range(at, at + url.length) }
}
/** A link to another note around the selection (`[[…]]`; none selected — the cursor inside, the notes offered). */
export const wikiLinkEdit: FormatEdit = (s) => {
  const r = s.selection.main
  const text = s.sliceDoc(r.from, r.to)
  return { changes: { from: r.from, to: r.to, insert: `[[${text}]]` }, selection: EditorSelection.cursor(r.from + 2 + text.length) }
}
