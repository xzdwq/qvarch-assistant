import { ALL_BLOCK_SPECS } from '../blocks/specs'
import type { CommandContext, NoteCommand } from './command'
import { GENERAL_COMMANDS } from './generalCommands'
import { noteCommand } from './registry'

/**
 * The «@» commands a new note can begin with: what one puts in is ready text (its `preset` form, as in a template). One that
 * asks for something first — a recording, a picture, a board or a chat made — begins none: such notes are only found.
 */
export interface NoteStarter {
  command: NoteCommand
  /** The function it belongs to, as the search has it (`block:http`, `command:todo`). */
  of: string
}

/** What a new note has: no values yet; what the app knows (a connection, the browser's site) — given over it. */
const freshContext = (known: Partial<CommandContext>): CommandContext => ({
  latin: false,
  notePath: '',
  freeName: (base, numbered) => (numbered ? `${base}1` : base),
  newestListName: () => undefined,
  firstDbConnection: () => '',
  currentSiteUrl: () => 'https://',
  now: () => new Date(),
  dateFormat: () => 'dd.MM.yyyy',
  newId: () => '',
  ...known,
})
function markdownOf(c: NoteCommand, known: Partial<CommandContext>): string | undefined {
  if (c.preset === false) return undefined
  const effect = (c.preset ?? c.run)(freshContext(known))
  return effect.kind === 'insertBlock' ? effect.markdown : undefined
}
/** The text of a new note begun with a command's component. */
export function starterText(id: string, known: Partial<CommandContext>): string {
  const md = markdownOf(noteCommand(id), known)
  if (md === undefined) throw new Error(`«@»: «${id}» begins no note`)
  return `${md}\n`
}

export const NOTE_STARTERS: readonly NoteStarter[] = [
  ...ALL_BLOCK_SPECS.flatMap((s) => (s.commands ?? []).map((command) => ({ command, of: `block:${s.kind}` }))),
  ...GENERAL_COMMANDS.map((command) => ({ command, of: `command:${command.id}` })),
]
  .filter(({ command }) => markdownOf(command, {}) !== undefined)
  .sort((a, b) => a.command.order - b.command.order)
