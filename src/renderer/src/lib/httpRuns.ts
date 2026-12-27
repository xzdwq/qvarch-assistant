import { reactive, ref, shallowReactive, shallowRef } from 'vue'
import type { HttpDoc, HttpRequest, HttpRunResult } from '@shared/http'
import { stepMark, type ChainPlan, type StepMark } from '@shared/httpChainPlan'
import { FeedKeeper, type FeedHead, type HttpFeed } from '@shared/httpFeed'
import { shortId } from '@shared/id'

/**
 * The HTTP runs, kept apart from the section: a request that streams and a folder's run go on in the main process
 * while other things are open (another request, another section) — what comes lands here; the section shows it when it
 * is back.
 */
export const results = reactive(new Map<string, HttpRunResult>())
export interface ChainRun {
  runId: string
  folderId: string
  plan: ChainPlan
  /** The steps done, in order (one list for the whole run: each step puts itself in). */
  steps: StepMark[]
  /** How many there will be when nothing stops it. */
  total: number
  running: boolean
  stopped?: string
  /** It wants changing requests confirmed. */
  needsYes?: string
  /** The answers of the failed steps (the first ones): a table's row opened shows its own, not the last row's. */
  failed: Map<string, HttpRunResult>
}
const FAILED_MAX = 50
export const failedKey = (row: number, id: string): string => `${row} ${id}`
/** The latest run (another object at each step). */
export const chainRun = shallowRef<ChainRun>()
/** A request opened from its folder's run: the folder to go back to (kept while the section is away). */
export const backTo = ref<string>()
/** The latest step (the open section takes its variables into its collection). */
export const lastStep = shallowRef<{ id: string; out: HttpRunResult }>()
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/** The person's yes to changing requests in a protected environment. */
export const sayYes = (question: string): boolean => confirm(`${question}\n\nОтправить?`)

/** A single request on its way: its id (to stop it, to write into it), its open stream as it is now. */
export interface GoingRun {
  runId: string
  live?: { head: FeedHead; feed: HttpFeed }
}
/** By the request's id: one at a time of each. */
export const going = shallowReactive(new Map<string, GoingRun>())
const keepers = new Map<string, { request: string; head?: FeedHead; keeper?: FeedKeeper }>()
let watching = false
function watchFeeds(): void {
  if (watching) return
  watching = true
  window.qa.onHttpFeed((runId, { head, messages }) => {
    const k = keepers.get(runId)
    if (!k) return
    if (head) Object.assign(k, { head, keeper: new FeedKeeper(head.kind) })
    if (!k.head || !k.keeper) return
    for (const m of messages) k.keeper.take(m)
    going.set(k.request, { runId, live: { head: k.head, feed: k.keeper.feed() } })
  })
}
/** The person's own run of a request, to its end (undefined — it is on its way already). */
export async function runRequest(req: HttpRequest, doc: HttpDoc): Promise<HttpRunResult | undefined> {
  if (going.has(req.id)) return undefined
  watchFeeds()
  const runId = shortId(11)
  const send = (sure: boolean) => window.qa.httpRun(plain(req), plain(doc), runId, { ask: true, sure, watch: true })
  keepers.set(runId, { request: req.id })
  going.set(req.id, { runId })
  try {
    let out = await send(false)
    if (out.needsYes && sayYes(out.needsYes)) out = await send(true)
    results.set(req.id, out)
    lastStep.value = { id: req.id, out }
    return out
  } finally {
    keepers.delete(runId)
    going.delete(req.id)
  }
}
export function abortRequest(id: string): void {
  const run = going.get(id)
  if (run) void window.qa.httpAbort(run.runId)
}
/** A message into a request's open WebSocket; whether it went (no — the person has not said yes). */
export async function sayInto(id: string, text: string): Promise<boolean> {
  const run = going.get(id)
  if (!run) throw new Error('Соединение уже закрыто')
  const question = await window.qa.httpSend(run.runId, text)
  if (!question) return true
  if (!sayYes(question)) return false
  await window.qa.httpSend(run.runId, text, true)
  return true
}

let started = false
function start(): void {
  if (started) return
  started = true
  window.qa.onHttpChain((runId, step) => {
    const c = chainRun.value
    if (!c || c.runId !== runId) return
    const mark = stepMark(step)
    results.set(step.id, step.out)
    c.steps.push(mark)
    if (mark.failed && c.failed.size < FAILED_MAX) c.failed.set(failedKey(step.row, step.id), step.out)
    chainRun.value = { ...c }
    lastStep.value = { id: step.id, out: step.out }
  })
}
/**
 * A folder run to its end: the run as it ended (undefined — another one is going). `yes` — who answers when it wants
 * changing requests confirmed (an agent has no one: it stops with the question).
 */
export async function startChain(folderId: string, plan: ChainPlan, doc: HttpDoc, yes?: (question: string) => boolean): Promise<ChainRun | undefined> {
  start()
  if (chainRun.value?.running) return undefined
  const end = await runOnce(folderId, plan, doc, false)
  return end.needsYes && yes?.(end.needsYes) ? runOnce(folderId, plan, doc, true) : end
}
async function runOnce(folderId: string, plan: ChainPlan, doc: HttpDoc, sure: boolean): Promise<ChainRun> {
  const runId = shortId(11)
  for (const id of plan.ids) results.delete(id)
  const passes = plan.onlyRows?.length ?? plan.rows?.length ?? 1
  chainRun.value = { runId, folderId, plan, steps: [], total: plan.ids.length * passes, running: true, failed: new Map() }
  let stopped: string | undefined
  let needsYes: string | undefined
  try {
    const end = await window.qa.httpChain(plain(plan), plain(doc), runId, { sure })
    // (asked before it began, or by a script's own request on the way)
    needsYes = end.needsYes ?? lastNeed(plan)
    stopped = end.stopped ?? end.needsYes
  } catch (e) {
    stopped = e instanceof Error ? e.message : String(e)
  }
  const run = { ...chainRun.value!, running: false, stopped, needsYes }
  chainRun.value = run
  return run
}
const lastNeed = (plan: ChainPlan): string | undefined => plan.ids.map((id) => results.get(id)?.needsYes).find(Boolean)

export function abortChain(): void {
  const c = chainRun.value
  if (c?.running) void window.qa.httpAbort(c.runId)
}
