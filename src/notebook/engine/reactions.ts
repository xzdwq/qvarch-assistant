import { reactive, toRaw } from 'vue'
import { NoteEnv, type RunEnv, type ValueChange } from './runEnv'
import { runItem, stopItem } from './runItem'
import { isLoopItem, itemError, itemIsSoft, runItemsIn, type BlockItem } from './runItems'
import { noteSource } from './noteSource'
import { isGone } from './runStore'
import type { NoteRun } from './runTypes'

/**
 * Blocks run by a value (`on=ws`): each time a run here gives `ws` a new value — a request answered, every message of
 * a stream, a block run again — the blocks waiting for it run, then the ones waiting for what those gave, and so on.
 * One change after another, each seen through with the value it came with (the next message may be here already); a
 * block runs once for a change at most — a circle ends by itself. Values typed in the note (data, tables), read from
 * the disk or come from someone else start nothing.
 */

/** So many changes wait at most: past it the oldest are let go (counted — said by who shows the stream). */
const WAITING_MAX = 5000

/** What the note's screen shows of the changes waiting for their blocks. */
export interface Waiting {
  waiting: number
  lost: number
}
/** One change on its way through the blocks. */
interface Wave {
  root: NoteEnv
  /** The names that changed, each with its value at that moment (none — as it is in the note). */
  names: Map<string, (() => unknown) | undefined>
  /** The blocks that do not run for it: who gave it, who has run, who was stopped. */
  past: Set<string>
  /** The note's text when the run was asked for. */
  text: string
  /** Its run was stopped. */
  over?: boolean
}
/** A block that failed on the way. */
export interface FailedReaction {
  key: string
  error: string
}

/** The note as a block run by a change sees it: the change's own values over the note's, what the block gives gathered. */
class WaveEnv extends NoteEnv {
  constructor(
    private readonly from: NoteEnv,
    private readonly own: Map<string, (() => unknown) | undefined>,
  ) {
    super(from.notePath)
  }
  // (what emit() gathers lives as long as the run that began it all: a whole stream is gathered into one)
  get root(): RunEnv {
    return this.from
  }
  values(): Record<string, unknown> {
    const out = super.values()
    for (const [name, value] of this.own) if (value) out[name] = value()
    return out
  }
  told(c: ValueChange): void {
    this.own.set(c.name, c.value)
  }
}

/** A note's changes: one queue for all its runs (two streams never run one block at once). */
class NoteReactions {
  readonly state = reactive<Waiting>({ waiting: 0, lost: 0 })
  private queue: Wave[] = []
  private now?: { wave: Wave; item?: BlockItem; env: WaveEnv }
  private going = false
  private readonly failed = new WeakMap<NoteEnv, FailedReaction>()
  /** Who waits for a run's changes to be seen through: asked again after each. */
  private waiters: Array<() => void> = []

  tell(root: NoteEnv, c: ValueChange, text: string): void {
    const last = this.queue.at(-1)
    // (what one run gives together — its result, its set(), its emit() — is one change)
    if (!c.each && last?.root === root && last.past.has(c.block) && !last.names.has(c.name)) return void last.names.set(c.name, c.value)
    if (!this.going) this.state.lost = 0
    this.queue.push({ root, names: new Map([[c.name, c.value]]), past: new Set([c.block]), text })
    if (this.queue.length > WAITING_MAX) {
      this.queue.shift()
      this.state.lost++
    }
    this.state.waiting = this.queue.length
    if (!this.going) void this.pump()
  }
  /** Nothing of this run waits or goes on any more; the block that failed on the way, if any. */
  async settled(root: NoteEnv): Promise<FailedReaction | undefined> {
    while (this.now?.wave.root === root || this.queue.some((w) => w.root === root)) await new Promise<void>((r) => this.waiters.push(r))
    return this.failed.get(root)
  }
  /** A block stopped by hand: it does not run for what waits already. */
  drop(key: string): void {
    for (const w of [...this.queue, ...(this.now ? [this.now.wave] : [])]) w.past.add(key)
  }
  /** A run stopped (none — all of the note's): its changes start nothing more, the block going on is stopped. */
  cut(root?: NoteEnv): void {
    this.queue = this.queue.filter((w) => root && w.root !== root)
    this.state.waiting = this.queue.length
    const now = this.now
    if (now && (!root || now.wave.root === root)) {
      now.wave.over = true
      if (now.item) stopItem(now.item, now.env)
    }
    this.stepped()
  }

  private stepped(): void {
    const all = this.waiters
    this.waiters = []
    for (const go of all) go()
  }
  private async pump(): Promise<void> {
    this.going = true
    try {
      // (the run that gave the first change is let end: all it gives is in)
      await new Promise((r) => setTimeout(r))
      for (let wave = this.queue.shift(); wave; wave = this.queue.shift()) {
        this.state.waiting = this.queue.length
        this.now = { wave, env: new WaveEnv(wave.root, wave.names) }
        try {
          await this.see(this.now)
        } catch {
          // (the note's text could not be read: this change starts nothing, the next ones go on)
        }
        this.now = undefined
        this.stepped()
      }
    } finally {
      this.going = false
    }
  }
  /** A change seen through: every block that waits for it, then for what they gave. */
  private async see(now: NonNullable<NoteReactions['now']>): Promise<void> {
    const { wave, env } = now
    if (isGone(wave.root.notePath)) return
    // (a stream goes on for long: the blocks as they are written now)
    const text = await textNow(wave)
    const all = reactingBlocks(text)
    while (!wave.over) {
      const ready = all.filter((x) => !wave.past.has(x.key) && x.info.on!.some((n) => wave.names.has(n)))
      // (one that waits for another of them too — after it)
      const item = ready.find((x) => !ready.some((y) => y !== x && !!y.info.name && x.info.on!.includes(y.info.name))) ?? ready[0]
      if (!item) return
      wave.past.add(item.key)
      now.item = item
      const ok = await runItem(item, env, text, { limited: true })
      now.item = undefined
      if (!ok && !itemIsSoft(item)) this.failed.set(wave.root, { key: item.key, error: itemError(item, env) })
    }
  }
}
/** The note's blocks run by a value (in a loop — by its passes only; one switched off — by hand only). */
export const reactingBlocks = (text: string): BlockItem[] => runItemsIn(text, undefined, { withSkipped: true }).filter((x): x is BlockItem => !isLoopItem(x) && !!x.info.on && !x.info.skip)

const textNow = async (w: Wave): Promise<string> => (await noteSource()?.text(w.root.notePath).catch(() => undefined)) ?? w.text

const byNote = new WeakMap<NoteRun, NoteReactions>()
function reactionsOf(n: NoteRun): NoteReactions {
  const raw = toRaw(n)
  let r = byNote.get(raw)
  if (!r) byNote.set(raw, (r = new NoteReactions()))
  return r
}

/** What the runs of this env give starts the blocks waiting for it. */
export function followChanges(env: RunEnv, text: string): void {
  const { root } = env
  if (root instanceof NoteEnv) root.onChange = (c) => reactionsOf(root.note).tell(root, c, text)
}
/** The blocks started by what this env's runs gave have all run: the one that failed, if any. */
export const reactionsSettled = async (env: RunEnv): Promise<FailedReaction | undefined> => (env.root instanceof NoteEnv ? reactionsOf(env.note).settled(env.root) : undefined)
/** A block stopped by hand: not started by what waits. */
export const dropReactions = (n: NoteRun, key: string): void => reactionsOf(n).drop(key)
/** A run's (none — all the note's) changes start nothing more. */
export const cutReactions = (n: NoteRun, env?: RunEnv): void => reactionsOf(n).cut(env?.root instanceof NoteEnv ? env.root : undefined)
/** How many changes of the note wait (followed by who shows it). */
export const reactionsWaiting = (n: NoteRun): Waiting => reactionsOf(n).state
