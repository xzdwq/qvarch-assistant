import type { EmitBatch } from '../../notebook/domain/emits'
import type { LoopResult } from '../../notebook/domain/loop'
import type { PwResult, PwStep } from './pwJob'

/** What the runners' worker processes send to the main process: one union per worker, handled by a table of its types. */

/** A run's emit() batch (any runner's process sends them the same way). */
export type EmitMessage = { type: 'emit'; batch: EmitBatch }

/** The loop's head (runner/loopWorker.ts): a pass it asks for, its end. */
export type LoopWorkerMessage = EmitMessage | { type: 'pass'; n: number; vars: Record<string, unknown> } | { type: 'end'; result: LoopResult }

/** A Playwright scenario (runner/pwWorker.ts): its steps as they go, its result. */
export type PwWorkerMessage = EmitMessage | { type: 'progress'; steps?: PwStep[] } | { type: 'done'; result?: PwResult }

/** A shell run on this PC (runner/shellWorker.ts): its shell's id, its output as it comes, its exit, a failure to start. */
export type ShellWorkerMessage = { type: 'pid'; pid: number } | { type: 'out'; stream: 'out' | 'err'; chunk: string } | { type: 'end'; exitCode: number } | { type: 'error'; message: string }

/** A handler for every type of a worker's messages (the compiler checks none is missing). */
export type MessageHandlers<M extends { type: string }> = { [K in M['type']]: (m: Extract<M, { type: K }>) => void }

/** A worker's message given to its type's handler; anything else (not an object, a type not known) — ignored. */
export function handleMessage<M extends { type: string }>(raw: unknown, handlers: MessageHandlers<M>): void {
  const type = raw && typeof raw === 'object' ? (raw as { type?: unknown }).type : undefined
  if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(handlers, type)) return
  ;(handlers[type as M['type']] as (m: M) => void)(raw as M)
}
