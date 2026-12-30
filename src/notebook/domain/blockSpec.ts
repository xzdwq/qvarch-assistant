import type { BlockInfo, ValueSource } from './blockInfo'
import type { Values } from './values'
import type { NoteCommand } from '../commands/command'
import type { AiPart } from '../../shared/agent/aiPart'

/** What a block kind tells the AI of itself. */
export type BlockAi = AiPart<{ inRun?: true }>

/**
 * A component of a note: what kinds there are, where one is in the text, and the description every kind
 * registers (`BlockSpec`) — how it is recognized, its name, its size before it is drawn, its «@» commands.
 */
/** A block kind: its module's folder name (blocks/<kind>/). What kinds there are — only the modules found (blocks/specs.ts). */
export type BlockKind = string

declare const RUNNABLE: unique symbol
/**
 * A kind its spec says runs (a step of «Выполнить всё» and of a loop's pass): got only through `isRunnableKind`, so
 * a kind known to run is never a plain string (and never the loop: `item.kind === 'loop'` tells a loop's item apart).
 */
export type RunnableKind = BlockKind & { readonly [RUNNABLE]: true }

/** A component found in the note's text. */
export interface NoteBlock {
  kind: BlockKind
  /** The first and the last line (1-based, inclusive). */
  line0: number
  line1: number
  /** The block's own text (all its lines). */
  src: string
}

/** A fence's opening line as the recognizers see it. */
export interface FenceHeader {
  /** The language, lower case (```Chart → chart). */
  lang: string
  /** The rest of the line after the language, as typed. */
  attrs: string
  /** The whole info line parsed (lang, name=, flags…). */
  info: BlockInfo
}

/** How a kind is found in the text. */
export type BlockDetector =
  /** A fenced block: its opening line decides (the scanner finds its closing fence). */
  | { by: 'fence'; matches(header: FenceHeader): boolean }
  /**
   * Lines of its own: `match` gives the index of the block's last line (0-based, inclusive) or undefined.
   * `order` — when it is tried, relative to the others and to fences (FENCE_SCAN_ORDER).
   */
  | { by: 'lines'; order: number; match(lines: readonly string[], i: number): number | undefined }

/** Line detectors with an order below this are tried before a fence is (a loop's start owns its head fence). */
export const FENCE_SCAN_ORDER = 30

export interface BlockSpec<K extends BlockKind = BlockKind> {
  kind: K
  /** Its name in the editor: the handle's hint, the drag label, «Удалить …». */
  title: string
  /** Its name in run reports, when it differs. */
  reportTitle?: string
  detect: BlockDetector
  /** Another way the text writes it: a line form beside its fence (`[toc]` — as other Markdown editors write it). */
  alsoDetect?: Extract<BlockDetector, { by: 'lines' }>
  /** Its height before it is drawn (px), from its text — the editor's scroll estimate. */
  estimateHeight(src: string): number
  /**
   * It may be in a document of the safe: what it shows and makes stays with the note (its text, its pictures, its
   * results) — nothing of it goes to a server, another note or the notebook's lists. In such a document the others are plain text.
   */
  safe?: true
  /** It runs: a step of «Выполнить всё» and of a loop's pass (its runner is in the run engine). */
  runnable?: boolean
  /** Its text as it is seen, for a copy of the note in the reading mode; none given — a fenced block's body, else nothing. */
  shownText?(src: string): string
  /** A runnable kind's short name on the tree's chips (see RunnableBlockSpec). */
  chip?: string
  /** The menu offers «Изменить как Markdown» (false: a line of its own with nothing to edit). */
  rawEditable: boolean
  /** It does not fold (it folds on its own — the chat; or is only a line). Every other folds to its head (FoldHead). */
  fold?: 'none'
  /** Its «@» commands (the menu's order is set in commands/registry). */
  commands?: NoteCommand[]
  /** The words the app-wide search finds it by — of a kind with no commands (else — its commands' words). */
  words?: readonly string[]
  /**
   * What the AI is told of it (required: a kind added says it): how it is written — what for, its settings (an example
   * in the guide stands for the sample of its «@» command); `inRun` — it takes part in a note's run without being a
   * step of it (a loop, a value shown live): its guide is told with the runnable ones.
   */
  ai: BlockAi
  /** Its value is published under its name with no run, as soon as its text gives one (engine/runNote). */
  publishWithoutRun?: PublishWithoutRun
}

/** What a block's text gives with no run: its value; `error` — the text is broken; none — not ready (a value missing). */
export type UnrunValue = { value: unknown } | { error: string } | undefined

/**
 * A kind published with no run (data, a template). A kind that also runs is published so only outside loops (a
 * loop's pass runs it with the pass's values).
 */
export interface PublishWithoutRun {
  /** Where the value is said to come from. */
  source: ValueSource
  /** It is filled from the note's values (published again whenever they change); else its text alone gives it. */
  usesValues: boolean
  valueOf(body: string, info: BlockInfo, values: Values): UnrunValue
}

/** What a runnable kind's runs are, as the engine treats them. */
interface RunnableTraits {
  runnable: true
  /** Its short name on a note's chips in the notebook's tree (db, js/ts, http…). */
  chip: string
  /** Its runs share the block's files: a loop with one anywhere inside goes pass by pass. */
  serialInLoop: boolean
  /** A test: a note's report counts its passed ones (under this label) and gives each in full; false — not a test. */
  test: false | { tally: string }
}
/** The spec of a kind that runs (its type marks it, so the runnable kinds are known to the compiler). */
export type RunnableBlockSpec<K extends BlockKind> = BlockSpec<K> & RunnableTraits

