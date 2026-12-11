import type { CommandContext, CommandEffect, MadeThing } from './command'
import { noteCommand } from './registry'
import type { PresetItem } from './notePresets'

/**
 * A template put in: its items turned into pieces of text (a command run in its template form), then into the lines
 * that go into the note. A word glues to the line before it, a line starts its own; a component stands apart from
 * text before it by a blank line (as the «@» menu puts it) and leaves a line after it to write on.
 */

/** A piece of a template: text, or what the editor does itself (the properties' panel; a thing made before it goes in). */
export type PresetStep = { kind: 'line' | 'word' | 'block'; text: string } | { kind: 'props' } | { kind: 'make'; what: MadeThing }
/** A piece of text (a thing made — already its component's Markdown). */
export type PresetPiece = Extract<PresetStep, { text: string }>

/** A command's effect in a template as a piece (what asks for something — none: such commands are not offered). */
function stepOf(e: CommandEffect): PresetStep | undefined {
  switch (e.kind) {
    case 'insertBlock':
      return { kind: 'block', text: e.markdown }
    case 'insertText':
      return e.keepMenu ? undefined : { kind: 'line', text: e.text }
    case 'props':
      return { kind: 'props' }
    case 'make':
      return { kind: 'make', what: e.what }
    case 'request':
      return undefined
  }
}

/**
 * A template's items as pieces, in order. `ctxWith(text)` — the commands' context that counts `text` (the pieces made
 * so far) as written: two components of one kind get names of their own.
 */
export function presetSteps(items: readonly PresetItem[], ctxWith: (written: string) => CommandContext): PresetStep[] {
  const steps: PresetStep[] = []
  const written = () => steps.flatMap((s) => ('text' in s ? [s.text] : [])).join('\n')
  for (const i of items) {
    switch (i.kind) {
      case 'line':
      case 'word':
        steps.push({ kind: i.kind, text: i.text })
        break
      case 'component': {
        const c = noteCommand(i.command)
        if (c.preset === false) break
        const step = stepOf((c.preset ?? c.run)(ctxWith(written())))
        if (step) steps.push(step)
        break
      }
    }
  }
  return steps
}

/** Only words: they go right where the cursor (the drop) is, into the line. */
export const isInlinePreset = (pieces: readonly PresetPiece[]): boolean => pieces.length > 0 && pieces.every((p) => p.kind === 'word')

/**
 * The lines the pieces make, put between the note's line `prev` (the one before; '' — none) and `next` (the one
 * after; undefined — the note ends).
 */
export function composePreset(pieces: readonly PresetPiece[], around: { prev: string; next?: string }): string {
  const lines: string[] = []
  let afterBlock = false
  for (const p of pieces) {
    switch (p.kind) {
      case 'word':
        if (lines.length && !afterBlock) lines[lines.length - 1] += p.text
        else lines.push(p.text)
        afterBlock = false
        break
      case 'line':
        lines.push(p.text)
        afterBlock = false
        break
      case 'block':
        if ((lines.length ? lines[lines.length - 1] : around.prev).trim()) lines.push('')
        lines.push(p.text)
        afterBlock = true
        break
    }
  }
  // (a line to write on after a component — unless an empty one follows already)
  if (afterBlock && (around.next === undefined || around.next.trim())) lines.push('')
  return lines.join('\n')
}
