import type { SqlMode } from '../../shared/sql'
import type { RunTrigger } from '../../shared/cronJobs'
import { isSafePath } from '../../shared/safe/safePath'
import { docRunOf, runWhoOf, type DocRun } from '../../shared/agent/docRuns'
import { runnableSpec } from '../blocks/specs'
import type { RunEnv } from './runEnv'
import { followChanges, reactionsSettled } from './reactions'
import { runItem } from './runItem'
import { isLoopItem, itemError, itemName, type RunItem } from './runItems'
import { isGone } from './runStore'
import { takeRunWaited } from './runWaits'

/**
 * Every run asked for — by a person, an AI agent, a harness check, a schedule — goes into the note's journal: who,
 * which block, when, how long, how it ended, whether it waited for a person. The app tells who the person here is and
 * where the journal is kept (the engine knows neither).
 */
export interface RunJournalHost {
  /** The person at this app (a run by hand is theirs). */
  person(): string
  record(notePath: string, run: DocRun): void
}
let host: RunJournalHost | undefined
export const setRunJournalHost = (h: RunJournalHost | undefined): void => void (host = h)

/** An item as a person reads it: its kind's title and its name («Оболочка «logs»»); unnamed — the title only. */
export function itemLabel(item: RunItem): string {
  const title = isLoopItem(item) ? 'Цикл' : runnableSpec(item.kind).title
  const name = itemName(item)
  return name ? `${title} «${name}»` : title
}

/**
 * An item run as asked (by `trigger`), then written into its note's journal; `all` — a part of «Выполнить всё». Over
 * when the blocks waiting for what it gave have run too (they are not in the journal: a stream would fill it).
 */
export async function runJournaled(item: RunItem, env: RunEnv, noteText: string, trigger: RunTrigger, opts: { sqlMode?: SqlMode; recheck?: string[]; all?: boolean } = {}): Promise<boolean> {
  const notePath = env.notePath
  const at = Date.now()
  // (a wait of an earlier run of it is not this one's)
  takeRunWaited(notePath, item.key)
  followChanges(env, noteText)
  const ok = await runItem(item, env, noteText, { ...opts, limited: opts.all || trigger.by !== 'hand' })
  const waited = takeRunWaited(notePath, item.key)
  // (renamed meanwhile — the journal of the note it is now)
  const now = env.notePath
  // (a document of the safe has no journal: it would tell its blocks' names)
  if (host && !isSafePath(now)) host.record(isGone(now) ? notePath : now, docRunOf({ at, ms: Date.now() - at, who: runWhoOf(trigger, host.person()), block: itemLabel(item), line: item.line, all: opts.all, ok, error: ok ? undefined : itemError(item, env), waited }))
  await reactionsSettled(env)
  return ok
}
