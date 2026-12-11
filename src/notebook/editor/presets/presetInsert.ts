import { ChangeSet, StateEffect, StateField, Transaction } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { withFrontMatter } from '@shared/notebook/noteProps'
import type { PresetItem } from '@nb/commands/notePresets'
import { composePreset, isInlinePreset, presetSteps, type PresetPiece } from '@nb/commands/presetPieces'
import { commandContext } from '../commandMenu/commandContext'
import { makeThing } from '../commandMenu/menuCreate'
import { componentRanges } from '../components/componentField'
import { COMPONENT_INPUT, editorHost } from '../editorHost'
import { addFrontMatter } from '../frontMatter'

/**
 * A note template (or one item of it) put into the note: at the cursor (a click), in a gap between lines or at a
 * point of a line (a drop; words only go into a line). Things to make first (a chat, a board) are made, and the
 * place is followed meanwhile through the edits; then all of it goes in as one edit (one undo), the properties'
 * panel too.
 */

/** Where it goes: the cursor; a gap between lines (a line's start or the note's end); a point inside a line (words). */
export type PresetTarget = { kind: 'cursor' } | { kind: 'gap'; at: number } | { kind: 'point'; at: number }

// ---------- a place followed while things are made ----------
const followPlace = StateEffect.define<{ id: number; at: number }>()
const forgetPlace = StateEffect.define<number>()
/** The places of insertions under way, moved with the edits made meanwhile. */
const placesField = StateField.define<ReadonlyMap<number, number>>({
  create: () => new Map(),
  update(v, tr) {
    let next = tr.docChanged ? new Map([...v].map(([id, at]) => [id, tr.changes.mapPos(at)])) : v
    for (const e of tr.effects) {
      if (e.is(followPlace)) next = new Map(next).set(e.value.id, e.value.at)
      else if (e.is(forgetPlace)) (next = new Map(next)).delete(e.value)
    }
    return next
  },
})
/** The editor's part of templates (the places followed). */
export const presetPlaces = placesField
let placeIds = 0

/** A position inside a component (not at its edge) — the gap after it. */
function outOfComponent(view: EditorView, at: number): number | undefined {
  const c = componentRanges(view.state).find((r) => at > r.from && at <= r.to)
  return c ? Math.min(view.state.doc.length, c.to + 1) : undefined
}

/** An insertion; `tail` — the characters at its end the cursor stays before. */
interface Insertion {
  from: number
  to: number
  insert: string
  tail?: number
}
/** The text the template's pieces make and where it goes. */
function placeLines(view: EditorView, pieces: readonly PresetPiece[], target: PresetTarget, at: number): Insertion {
  const doc = view.state.doc
  const lineText = (n: number) => (n >= 1 && n <= doc.lines ? doc.line(n).text : undefined)
  const gap = target.kind === 'cursor' ? outOfComponent(view, at) : at
  if (gap === undefined) {
    // the cursor's line: an empty one is filled; else the lines go after it (it is never split)
    const line = doc.lineAt(at)
    if (!line.text.trim()) return { from: line.from, to: line.to, insert: composePreset(pieces, { prev: lineText(line.number - 1) ?? '', next: lineText(line.number + 1) }) }
    return { from: line.to, to: line.to, insert: `\n${composePreset(pieces, { prev: line.text, next: lineText(line.number + 1) })}` }
  }
  const line = doc.lineAt(gap)
  // the note's end after its last line's text: on a line of its own
  if (gap > line.from) return { from: gap, to: gap, insert: `\n${composePreset(pieces, { prev: line.text })}` }
  if (!line.text.trim()) return { from: line.from, to: line.to, insert: composePreset(pieces, { prev: lineText(line.number - 1) ?? '', next: lineText(line.number + 1) }) }
  // (before a line of text: the line break after the template's last line is the line's own — the cursor stays before it)
  return { from: gap, to: gap, insert: `${composePreset(pieces, { prev: lineText(line.number - 1) ?? '', next: line.text })}\n`, tail: 1 }
}

/** The insertion of a pure inserting rewrite (the properties' panel made): what it puts in, where. */
function insertionOf(before: string, after: string): { from: number; insert: string } {
  let p = 0
  while (p < before.length && before[p] === after[p]) p++
  return { from: p, insert: after.slice(p, p + after.length - before.length) }
}

/** The template's items put into the note (a component made anew — a chat, a board — first; failed — said, left out). */
export async function insertPreset(view: EditorView, items: readonly PresetItem[], target: PresetTarget): Promise<void> {
  if (view.state.readOnly || !items.length) return
  const host = view.state.facet(editorHost)
  const notePath = host.notePath()
  const steps = presetSteps(items, (written) => commandContext(view, notePath, '', written))
  const id = ++placeIds
  view.dispatch({ effects: followPlace.of({ id, at: target.kind === 'cursor' ? view.state.selection.main.head : target.at }) })
  const pieces: PresetPiece[] = []
  let props = false
  for (const s of steps) {
    switch (s.kind) {
      case 'props':
        props = true
        break
      case 'make': {
        const md = await makeThing(s.what, notePath, (m) => host.warn(m))
        if (md) pieces.push({ kind: 'block', text: md })
        break
      }
      default:
        pieces.push(s)
    }
  }
  // (the editor may be gone meanwhile: the note closed)
  if (!view.dom.isConnected) return
  const at = view.state.field(placesField, false)?.get(id) ?? view.state.selection.main.head
  view.dispatch({ effects: forgetPlace.of(id) })
  if (!pieces.length) return props ? addFrontMatter(view) : undefined
  const inline = isInlinePreset(pieces) && (target.kind !== 'cursor' || outOfComponent(view, at) === undefined)
  const change: Insertion = inline ? { from: at, to: at, insert: pieces.map((p) => p.text).join('') } : placeLines(view, pieces, target, at)
  let changes = view.state.changes({ from: change.from, to: change.to, insert: change.insert })
  let anchor = change.from + change.insert.length - (change.tail ?? 0)
  if (props) {
    const text = changes.apply(view.state.doc).toString()
    const fm = insertionOf(text, withFrontMatter(text))
    if (fm.insert) {
      const more = ChangeSet.of(fm, text.length)
      changes = changes.compose(more)
      anchor = more.mapPos(anchor)
    }
  }
  view.dispatch({ changes, selection: { anchor }, annotations: Transaction.userEvent.of(COMPONENT_INPUT), scrollIntoView: true })
  view.focus()
}
