import type { VarHint } from './httpEnv'

/**
 * A text with `{{variables}}` as it is shown while nobody edits it: each variable's place with its value, the text
 * between them as it is.
 */

/** A part of the text (`from`…`to`); a variable's place has `name`, and `hint` when the variable is known. */
export interface VarPiece {
  from: number
  to: number
  /** As it is written. */
  text: string
  name?: string
  hint?: VarHint
}
const PLACE = /\{\{\s*([^{}]+?)\s*\}\}/g
/** Longer values are cut: the place stays readable. */
const SHOWN_MAX = 120

/** The parts of a text one after another, none left out; `find` — a variable by its name. */
export function varPieces(text: string, find: (name: string) => VarHint | undefined): VarPiece[] {
  const out: VarPiece[] = []
  let at = 0
  const plain = (to: number) => void (to > at && out.push({ from: at, to, text: text.slice(at, to) }))
  for (const m of text.matchAll(PLACE)) {
    plain(m.index)
    at = m.index + m[0].length
    const hint = find(m[1])
    out.push({ from: m.index, to: at, text: m[0], name: m[1], ...(hint ? { hint } : {}) })
  }
  plain(text.length)
  return out
}
/** What stands in a variable's place: its value on one line, cut; an empty one — said so; an unknown one — as written. */
export function pieceShown(p: VarPiece): string {
  if (!p.hint) return p.text
  const line = p.hint.value.replace(/\s+/g, ' ').trim()
  if (!line) return 'пусто'
  return line.length > SHOWN_MAX ? `${line.slice(0, SHOWN_MAX)}…` : line
}
/** What a variable's place says on hover. */
export const pieceTitle = (p: VarPiece): string | undefined => (p.name === undefined ? undefined : p.hint ? `{{${p.name}}} · ${p.hint.from}` : `{{${p.name}}} — нет значения`)
