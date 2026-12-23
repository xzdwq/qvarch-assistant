import { computed, shallowRef } from 'vue'
import type { CommandContext, FieldPick, NoteCommand } from '@nb/commands/command'
import { fieldSelection, focusedField, holdField, insertIntoField, releaseField, type NoteField } from '../fieldInsert'

/**
 * The toolbar's commands while a block's field is being typed in (a table's cell): the text they make goes into
 * that field, not the note — a plain text (a date) at once, a sub-menu's (emoji, a currency) from its picker opened
 * beside the field. What makes no text (a component) goes into the note as ever.
 */
export function useFieldCommands(root: () => HTMLElement | undefined) {
  /** The picker open: what it picks, the field it is for, where the text goes there. */
  const picking = shallowRef<{ kind: FieldPick; field: NoteField; sel: [number, number] }>()

  /** The command carried out into the field being typed in; false — none is (the note's turn). */
  function runInField(cmd: NoteCommand, ctx: () => CommandContext): boolean {
    const r = root()
    const field = r && focusedField(r)
    if (!field) return false
    if (cmd.fieldPick) {
      holdField(field)
      picking.value = { kind: cmd.fieldPick, field, sel: fieldSelection(field) }
      return true
    }
    const e = cmd.run(ctx())
    if (e.kind !== 'insertText' || e.keepMenu) return false
    // (a word of its own — a date — never glued to the word before it: «20» + a date is not «2023.12.2026»)
    const [at] = fieldSelection(field)
    const glued = at > 0 && /[\p{L}\p{N}]/u.test(field.value.charAt(at - 1)) && /^[\p{L}\p{N}]/u.test(e.text)
    insertIntoField(field, glued ? ` ${e.text}` : e.text)
    return true
  }
  /** The picker's text put in its field. */
  function pick(text: string): void {
    const p = picking.value
    if (!p) return
    picking.value = undefined
    releaseField(p.field, true)
    insertIntoField(p.field, text, p.sel)
  }
  /** The picker shown (closed with no pick — the field let go: the focus back to it when nothing else has it). */
  const open = computed({
    get: () => !!picking.value,
    set: (on) => {
      const p = picking.value
      if (on || !p) return
      picking.value = undefined
      const el = document.activeElement
      releaseField(p.field, !el || el === document.body)
    },
  })
  return { picking, open, pick, runInField }
}
export type FieldCommands = ReturnType<typeof useFieldCommands>
