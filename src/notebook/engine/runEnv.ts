import { toRaw } from 'vue'
import type { ValueSource } from '../domain/blockInfo'
import { loopAt, type LoopRange } from '../domain/loop'
import { noteParseOf } from '../domain/noteParse'
import { jsonClone, type Values } from '../domain/values'
import { homeOfRun, noteRun, pathOfRun, publishIntoRun, valuesOfRun } from './runStore'
import { keyNow, keyStarted, runSettled } from './runKeys'
import type { BlockRun, LoopRun, NoteRun, PassRun } from './runTypes'

/** A value a run gave: whose, what it was then (none — as it is in the note). */
export interface ValueChange {
  name: string
  /** The block (its run's key) that gave it. */
  block: string
  value?: () => unknown
  /** One of many that come one after another (a stream's message): never taken together with the next. */
  each?: boolean
}

/**
 * Where a block runs: the values it sees, where what it publishes goes, where its run is kept, and the id its run
 * goes by in the main process (to stop it). The note's own (NoteEnv) — its context; a loop's pass (PassEnv) — the
 * pass's values over the note's (or the outer pass's), what it publishes kept with the pass.
 */
export abstract class RunEnv {
  constructor(
    /** The note's path when this env was made. */
    protected readonly startPath: string,
  ) {}
  /** The note's runs (the object: it follows a rename of the note). */
  abstract readonly note: NoteRun
  /** The note's path now (renamed while a run goes — the new one). */
  abstract readonly notePath: string
  /** '' — the note's; `@<loop>#<n>…` — a pass's (nested passes add up). */
  abstract readonly id: string
  /** The blocks' runs kept here. */
  abstract readonly runs: Record<string, BlockRun>
  /** The loops' runs kept here. */
  abstract readonly loops: Record<string, LoopRun>
  /** The values a block here sees, by name. */
  abstract values(): Values
  /** A value a block here published (by its name, or set() of code); `quiet` — its changes were told as they came. */
  abstract publish(name: string, value: unknown, from: ValueSource, block: string, quiet?: boolean): void
  /** A value changed: the blocks waiting for it run (reactions). */
  abstract told(c: ValueChange): void
  /** The run it is part of: the note's env it started in (a pass's — its loop's). What emit() gathers lives as long. */
  abstract readonly root: RunEnv
  /** The number of the pass it is (the innermost loop's); none — the note's own. */
  abstract readonly passNumber: number | undefined
  /** A value seen here was gathered by a run that did not end well (stopped, failed) — what came is all there is. */
  abstract isPartial(name: string): boolean
  /**
   * The id a block's (or a loop's) run goes by in the main process — the note it started in and the key it started
   * with (the note renamed, its results moved meanwhile: stopped from where they are now).
   */
  runSlot(key: string): string {
    return `${homeOfRun(this.note)}#${this.id ? key : keyStarted(this.notePath, key)}${this.id}`
  }
  /** Where a run started under `key` keeps its results now (the note's own runs may move: a block given its id). */
  keyNow(key: string): string {
    return this.id ? key : keyNow(this.notePath, key)
  }
  /** A block's run written here (and wherever it is shown); the run as kept. A run over — its key settled. */
  recordRun(key: string, run: BlockRun): BlockRun {
    const k = this.keyNow(key)
    this.runs[k] = run
    if (run.state !== 'run' && !this.id) runSettled(this.notePath, key)
    this.onRunRecorded(k, run)
    return run
  }
  /** A run written: the env shows it elsewhere too (a pass — on the note's block when it is the pass shown). */
  protected onRunRecorded(_key: string, _run: BlockRun): void {}
}

/** The note itself: its context, its blocks' runs. */
export class NoteEnv extends RunEnv {
  readonly id = ''
  readonly note: NoteRun
  /** Who is told of the values changed here (none — no one waits for them). */
  onChange?: (c: ValueChange) => void
  constructor(path: string) {
    super(path)
    this.note = noteRun(path)
  }
  get notePath(): string {
    return pathOfRun(this.note, this.startPath)
  }
  get root(): RunEnv {
    return this
  }
  get runs(): Record<string, BlockRun> {
    return this.note.runs
  }
  get loops(): Record<string, LoopRun> {
    return this.note.loops
  }
  readonly passNumber = undefined
  values(): Values {
    return valuesOfRun(this.note)
  }
  isPartial(name: string): boolean {
    return !!this.note.ctx[name]?.partial
  }
  publish(name: string, value: unknown, from: ValueSource, block: string, quiet = false): void {
    publishIntoRun(this.note, this.notePath, name, value, from, block)
    const given = toRaw(toRaw(this.note).ctx[name])?.value
    if (!quiet) this.told({ name, block, value: () => given })
  }
  told(c: ValueChange): void {
    this.onChange?.(c)
  }
}

/** The blocks (their keys) that ran in each loop's passes: gathered as they run — never all passes looked through again. */
const passBlocks = new WeakMap<LoopRun, Set<string>>()
export function blocksOfPasses(lr: LoopRun): Set<string> {
  const raw = toRaw(lr)
  let keys = passBlocks.get(raw)
  // (a loop read from the disk or got from the server: looked through once)
  if (!keys) passBlocks.set(raw, (keys = new Set(raw.passes.flatMap((p) => Object.keys(toRaw(p).runs ?? {})))))
  return keys
}

/** A loop's pass: its values over the outer ones; what it publishes — its own (set() — the outer's too, when serial). */
export class PassEnv extends RunEnv {
  readonly id: string
  constructor(
    readonly outer: RunEnv,
    readonly loopKey: string,
    /** The pass (as the loop's run holds it — Vue's proxy: what reads it follows it). */
    readonly pass: PassRun,
    /** Passes go one after another: a set() of this pass is the outer env's at once (the next passes see it). */
    readonly serial: boolean,
    readonly loopRun: LoopRun,
  ) {
    super(outer.notePath)
    this.id = `${outer.id}@${loopKey}#${pass.n}`
  }
  get note(): NoteRun {
    return this.outer.note
  }
  get notePath(): string {
    return this.outer.notePath
  }
  get root(): RunEnv {
    return this.outer.root
  }
  // (made on first use: an old pass of a long loop has let its runs go — reading its values writes nothing)
  get runs(): Record<string, BlockRun> {
    return (this.pass.runs ??= {})
  }
  get loops(): Record<string, LoopRun> {
    return (this.pass.loops ??= {})
  }
  values(): Values {
    // (read through Vue — a computed of a table / a value in the loop follows the pass's values)
    for (const k in this.pass.values) void this.pass.values[k]
    return { ...this.outer.values(), ...(jsonClone(this.pass.vars) as object), loop: { n: this.pass.n, index: this.pass.n - 1 }, ...toRaw(this.pass.values) }
  }
  get passNumber(): number {
    return this.pass.n
  }
  isPartial(name: string): boolean {
    // (the pass's own values and the ones it was given are whole)
    return name in this.pass.values || name in this.pass.vars ? false : this.outer.isPartial(name)
  }
  publish(name: string, value: unknown, from: ValueSource, block: string): void {
    this.pass.values[name] = jsonClone(value)
    if (from === 'set' && this.serial) this.outer.publish(name, value, from, block)
  }
  // (what a pass publishes is its own; what emit() gathers — the note's)
  told(c: ValueChange): void {
    this.outer.told(c)
  }
  /** This pass is the one the loop shows (picked, or the last). */
  isShown(): boolean {
    const lr = this.loopRun
    return toRaw(lr.passes[lr.sel ?? lr.passes.length - 1]) === toRaw(this.pass)
  }
  protected onRunRecorded(key: string, run: BlockRun): void {
    blocksOfPasses(this.loopRun).add(key)
    if (this.isShown()) this.note.runs[key] = run
  }
}

/**
 * A block's env by its place: in a loop — the pass shown of that loop (a block run alone in a loop runs in that pass
 * again: its values, its result kept with it); otherwise the note's.
 */
export function envAtLine(path: string, line: number, text: string): RunEnv {
  return envResolver(path, text)(line)
}
/**
 * The envs of a text's lines, its loops found once (the editor asks for many lines at a time: {{ value }} chips).
 */
export function envResolver(path: string, text: string): (line: number) => RunEnv {
  const { loops } = noteParseOf(text)
  // (by the loop's place: two loops may share a key — a duplicated one)
  const byLoop = new Map<number, RunEnv>()
  const note = new NoteEnv(path)
  const envOf = (l: LoopRange | undefined): RunEnv => {
    if (!l) return note
    const known = byLoop.get(l.line0)
    if (known) return known
    const outer = envOf(loopAt(loops, l.line0))
    const lr = noteRun(path).loops[l.key]
    const p = lr?.passes[lr.sel ?? lr.passes.length - 1]
    const env = p ? new PassEnv(outer, l.key, p, l.info.parallel <= 1, lr) : outer
    byLoop.set(l.line0, env)
    return env
  }
  return (line) => envOf(loopAt(loops, line))
}
