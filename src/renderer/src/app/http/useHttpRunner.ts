import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { allRequests, type HttpRunResult } from '@shared/http'
import type { HttpHistoryItem } from '@shared/httpAnswer'
import { chainPlan, failedPlan, type ChainPlan } from '@shared/httpChainPlan'
import { takeDocVars } from '@shared/httpEnv'
import { abortRequest, chainRun, going, lastStep, results, runRequest, sayInto, sayYes, startChain } from '../../lib/httpRuns'
import { hasKeys } from '../../lib/views'
import type { HttpCollection } from './useHttpCollection'

export type ResponseTab = 'result' | 'checks' | 'messages' | 'body' | 'headers' | 'log'
/** A kept run shown in the answer's place. */
export interface PastRun {
  item: HttpHistoryItem
  out: HttpRunResult
}
/** The tab an outcome opens on: what failed first, else what the person made the script for, else the body. */
const firstTab = (out: HttpRunResult): ResponseTab => (out.error && !out.response ? 'log' : out.checks?.some((c) => !c.ok) ? 'checks' : out.hasResult ? 'result' : out.response?.feed ? 'messages' : 'body')

/**
 * Running from the HTTP section: the selected request or the selected folder, in the main process (they go on while
 * you look around; a stream is seen as it comes). The variables a run sets come back into the
 * collection. Ctrl+Enter runs what is selected.
 */
export function useHttpRunner({ doc, req, folder }: HttpCollection) {
  const mine = computed(() => (req.value ? going.get(req.value.id) : undefined))
  const running = computed(() => !!mine.value)
  /** The selected request's open stream: its answer so far. */
  const live = computed<HttpRunResult | undefined>(() => {
    const now = mine.value?.live
    return now && { response: { ...now.head, body: '', time: 0, size: 0, feed: now.feed }, hasResult: false, logs: [], vars: {}, chain: [] }
  })
  const past = shallowRef<PastRun>()
  const result = computed(() => past.value?.out ?? live.value ?? (req.value ? results.get(req.value.id) : undefined))
  const rtab = ref<ResponseTab>('body')

  /** A kept run of the selected request shown (none given — the latest one). */
  async function showPast(id?: string): Promise<void> {
    const request = req.value?.id
    if (!request) return
    const live = results.get(request)
    const list = await window.qa.httpHistory(request)
    const item = id ? list.find((x) => x.id === id) : list[0]
    const out = item && (await window.qa.httpHistoryOpen(request, item.id))
    // (another request is picked by now, or a run of it has just ended)
    if (!item || !out || req.value?.id !== request || results.get(request) !== live) return
    past.value = { item, out }
    rtab.value = firstTab(out)
  }
  const forgetPast = () => void (past.value = undefined)
  // a request opened that has not run since the app started: its last kept answer
  watch(
    () => req.value?.id,
    (id) => {
      forgetPast()
      if (id && !results.has(id) && !going.has(id)) void showPast().catch(() => undefined)
    },
    { immediate: true },
  )
  watch(() => mine.value?.live?.head, (open) => void (open && (rtab.value = 'messages')), { immediate: true })
  // a new answer (from here, a folder's run, an agent) takes the place of the kept one
  watch(() => req.value && results.get(req.value.id), (out) => void (out && forgetPast()))

  async function run(): Promise<void> {
    const r = req.value
    if (!r || running.value) return
    forgetPast()
    const out = await runRequest(r, doc)
    // (another request may be shown by now)
    if (out && req.value?.id === r.id) rtab.value = firstTab(out)
  }
  const abortSingle = () => void (req.value && abortRequest(req.value.id))
  const say = (text: string) => (req.value ? sayInto(req.value.id, text) : Promise.resolve(false))
  // a run's end, a folder's step (they run in the main process) — the variables it changed into this collection too
  // (each step's at once: a step holds only its own changes, none may be missed)
  watch(lastStep, (s) => void (s && takeDocVars(doc, s.out.env, s.out.vars)), { flush: 'sync' })

  // ---------- a folder: its requests in order ----------
  const folderReqs = computed(() => (folder.value ? allRequests(folder.value.children) : []))
  /** This folder's run (the latest one). */
  const myChain = computed(() => (folder.value && chainRun.value?.folderId === folder.value.id ? chainRun.value : undefined))
  const chainBusy = computed(() => !!chainRun.value?.running)
  /** Why the folder cannot be run (its data table does not read). */
  const planError = ref('')
  function start(plan: () => ChainPlan | undefined): void {
    const f = folder.value
    planError.value = ''
    if (!f || chainBusy.value || !folderReqs.value.length) return
    try {
      const p = plan()
      if (p) void startChain(f.id, p, doc, sayYes)
    } catch (e) {
      planError.value = e instanceof Error ? e.message : String(e)
    }
  }
  const runFolder = () => start(() => folder.value && chainPlan(folder.value, folderReqs.value.map((x) => x.req.id)))
  /** Only what failed in the latest run. */
  const rerunFailed = () => start(() => myChain.value && failedPlan(myChain.value.plan, myChain.value.steps))
  watch(() => folder.value?.id, () => (planError.value = ''))

  function onKey(e: KeyboardEvent): void {
    // (kept in «Инструменты» or beside another section in a split: only while its area is the one in use)
    if (!hasKeys('http')) return
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      // a folder picked — all of it
      void (folder.value ? runFolder() : run())
    }
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

  return { running, live, say, result, past, showPast, forgetPast, rtab, run, abortSingle, folderReqs, myChain, chainBusy, planError, runFolder, rerunFailed }
}
