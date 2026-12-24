import type { NoteBlock } from './blockSpec'
import { findBlocks } from './findBlocks'
import { findLoops, loopDepths, type LoopRange } from './loop'

/**
 * A note's text read once per version: its lines, components and loops, shared by all that draw the note (each key
 * typed asks for them several times over). Read-only: the same objects go to every caller.
 */
export class NoteParse {
  readonly lines: readonly string[]
  private found?: readonly NoteBlock[]
  private ranges?: readonly LoopRange[]
  private bands?: Uint8Array
  constructor(readonly text: string) {
    this.lines = text.split('\n')
  }
  get blocks(): readonly NoteBlock[] {
    return (this.found ??= findBlocks(this.lines))
  }
  get loops(): readonly LoopRange[] {
    return (this.ranges ??= findLoops(this.lines))
  }
  /** How many loops each line is in (loopDepths). */
  get depth(): Uint8Array {
    return (this.bands ??= loopDepths(this.loops, this.lines.length))
  }
}

/** The versions kept: the note being typed in and the one before the key, a second pane's, one more. */
const KEPT = 4
const kept: NoteParse[] = []
/** A text's parse (kept while it is among the last ones asked for). */
export function noteParseOf(text: string): NoteParse {
  const i = kept.findIndex((p) => p.text === text)
  if (i === 0) return kept[0]
  const p = i > 0 ? kept.splice(i, 1)[0] : new NoteParse(text)
  kept.unshift(p)
  if (kept.length > KEPT) kept.pop()
  return p
}

const texts = new WeakMap<object, string>()
/** An editor document's text (a document never changes: made into a string once, however many ask). */
export function docText(doc: { toString(): string }): string {
  let t = texts.get(doc)
  if (t === undefined) texts.set(doc, (t = doc.toString()))
  return t
}
