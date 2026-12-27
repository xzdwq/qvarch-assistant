import type { SqlMode } from '../../shared/sql'
import { errorText } from './runApi'
import type { RunEnv } from './runEnv'
import { isLoopItem, type RunItem } from './runItems'
import { runLoop, stopLoopRun } from './runLoop'
import { runnerOf } from './runners'
import { saveRunsSoon } from './runStore'

/**
 * One thing run in its env: a block by its kind's runner, a loop with all its passes. What is thrown before a run
 * begins (a broken request text, no connections list…) becomes the item's error — a run never throws.
 */
export async function runItem(item: RunItem, env: RunEnv, noteText: string, opts: { sqlMode?: SqlMode; recheck?: string[]; limited?: boolean } = {}): Promise<boolean> {
  try {
    if (isLoopItem(item)) return await runLoop(item.loop, env, noteText, { runChild: runItem, stopChild: stopItem })
    return await runnerOf(item.kind).run({ env, item, noteText, sqlMode: opts.sqlMode, limited: opts.limited || !!env.id, ...(opts.recheck?.length ? { recheck: opts.recheck } : {}) })
  } catch (e) {
    recordItemError(item, env, errorText(e))
    saveRunsSoon(env.notePath)
    return false
  }
}
/** An item's run going on in an env stopped (a loop — its head and its passes' blocks). */
export function stopItem(item: RunItem, env: RunEnv): void {
  if (isLoopItem(item)) return stopLoopRun(env.runSlot(item.key))
  return runnerOf(item.kind).stop(env, item.key)
}
function recordItemError(item: RunItem, env: RunEnv, error: string): void {
  if (isLoopItem(item)) Object.assign((env.loops[env.keyNow(item.key)] ??= { state: 'error', at: Date.now(), passes: [] }), { state: 'error', error })
  else env.recordRun(item.key, { state: 'error', at: Date.now(), error })
}
