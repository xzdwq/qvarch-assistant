import type { FormatEdit } from '../editor/toolbar/formatEdits'
import type { AiPart } from '../../shared/agent/aiPart'
import type { ComponentGroup } from './commandGroups'

/**
 * A command of the note's «@» menu (as Notion's «/»): what it is called, how it is found, and what it does — as
 * data (`CommandEffect`), so a command is a pure function the editor carries out and a test can check.
 */

/** What the editor knows when a command runs (the note, its values, the app's state a command may offer). */
export interface CommandContext {
  /** The query after «@» is typed in Latin letters (a sub-menu keyword is typed back in the same script). */
  latin: boolean
  /** The note's path in the vault ('' — no note). */
  notePath: string
  /** A block name not taken in this note: base, base2, base3… (`numbered` — base1, base2…: the bare base is not a name of its own). */
  freeName(base: string, numbered?: boolean): string
  /** The name of the note's newest value that is a list (a query's rows, data) — what a loop / a template goes over. */
  newestListName(): string | undefined
  /** The first database connection's name ('' — none yet). */
  firstDbConnection(): string
  /** The site the built-in browser talked to last ('https://' — none). */
  currentSiteUrl(): string
  now(): Date
  /** The date format the person chose last (shared/dateFormat tokens). */
  dateFormat(): string
  /** A short random id (a new component's own id). */
  newId(): string
}

/** What a command does, carried out by the editor. */
export type CommandEffect =
  /** A component on lines of its own where «@» was; its first field takes the focus. */
  | { kind: 'insertBlock'; markdown: string }
  /** «@…» replaced by a text; `keepMenu` — the menu stays open (a sub-menu: emoji, a table's size, boards); `complete` — the completion list opens (a code fence's languages). */
  | { kind: 'insertText'; text: string; keepMenu?: boolean; complete?: boolean }
  /** «@…» removed and the app asked to do something (record a voice note, pick a picture). */
  | { kind: 'request'; action: 'record' | 'pickImage' }
  /** «@…» removed and the note's properties' panel made (front matter) and shown. */
  | { kind: 'props' }
  /** A new thing of its own made (a board, a chat) and its component put in where «@» was. */
  | { kind: 'make'; what: MadeThing }

/** What a command can make anew before its component goes in. */
export const MADE_THINGS = ['board', 'chat'] as const
export type MadeThing = (typeof MADE_THINGS)[number]

/** A command typed together with what it is about («@get https://…», «@select * from t»): inserted with it filled in. */
export interface CommandWithArg {
  /** The whole query after «@» (its groups — what the command takes). */
  pattern: RegExp
  /** The menu's line for it: what will be inserted. */
  title(m: RegExpExecArray): string
  run(ctx: CommandContext, m: RegExpExecArray): CommandEffect
}

export interface NoteCommand {
  /** Unique among all the «@» commands (a test checks). */
  id: string
  /** Its place in the «@» menu (ascending; a test keeps them distinct). */
  order: number
  /** Its group in the components' menu. */
  group: ComponentGroup
  title: string
  hint: string
  /** An icon name of the Icon component. */
  icon: string
  /** Words it is found by (Russian and English, synonyms — «curl», «get» for HTTP): a whole word first, then a word's start, then a part. */
  words: readonly string[]
  run(ctx: CommandContext): CommandEffect
  /**
   * Run from the toolbar: a formatting edit tried first (the selection made the thing, a block taken apart); it has
   * nothing to do (undefined) — the command runs at the cursor.
   */
  edit?: FormatEdit
  /** Typed with its argument — offered first, filled in. */
  withArg?: CommandWithArg
  /**
   * Put in from a note template (nothing to ask in: no sub-menu, no dialog): what it inserts then. None — `run` as
   * is; false — not offered in templates (what it needs is picked each time: an emoji, a picture, a recording).
   */
  preset?: false | ((ctx: CommandContext) => CommandEffect)
  /**
   * Its sub-menu as a picker of its own, for a block's field (a table's cell): a command run while one is being typed
   * in puts its text there — a sub-menu's, picked in this picker beside the field.
   */
  fieldPick?: FieldPick
}

/** The pickers a field's command opens beside it (one text picked — put in the field). */
export const FIELD_PICKS = ['emoji', 'currency'] as const
export type FieldPick = (typeof FIELD_PICKS)[number]

/**
 * An «@» command that is no block kind's (plain Markdown, a sub-menu): a module of its own, `commands/general/<id>.ts`
 * (its `command`). It says what the AI is told of it — a block kind's command is told by its spec.
 */
export interface GeneralCommand extends NoteCommand {
  /** Offered in a document of the safe too (a block kind's command — by its spec). */
  safe?: true
  ai: AiPart
}
