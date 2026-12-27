import { computed, ref, shallowRef, watch } from 'vue'
import type { MetricDetail, ServerMetricId } from '@shared/ssh/serverMetrics'
import type { ServerStats } from '@shared/ssh/serverStats'
import { remoteError } from '@shared/remoteError'
import { useSshStats } from './ssh'
import { dockOn, termDock } from './termDock'
import { termLayout, useTermSessions } from './terminal'

/**
 * The server's figures over the terminal: whose they are — the server of the tab in front, while the terminal is on
 * screen (main reads only that one) — the processor's last readings for its little graph, and a figure's details.
 */

const KEEP = 'qa.term.serverBar'
/** The line is wanted (the button by the tabs), remembered. */
export const serverBarOn = ref(localStorage.getItem(KEEP) !== 'off')
watch(serverBarOn, (on) => localStorage.setItem(KEEP, on ? 'on' : 'off'))

const pageShown = ref(!document.hidden)
document.addEventListener('visibilitychange', () => (pageShown.value = !document.hidden))

const sessions = useTermSessions()
const stats = useSshStats()

/** The SSH tab in front, connected and on screen. */
const front = computed(() => {
  if (!serverBarOn.value || !pageShown.value || !(dockOn.value || termDock.sectionShown)) return undefined
  const s = sessions.value.find((x) => x.id === termLayout.panes[termLayout.cur]?.active)
  return s?.ssh && s.exited === undefined ? s.ssh : undefined
})
const frontId = computed(() => front.value?.id)
watch(frontId, (id) => void window.qa.ssh('watchStats', id), { immediate: true })

export interface ShownServer {
  id: string
  /** Its address in the session (its own name comes with the figures). */
  address: string
  /** Not read yet — none. */
  stats?: ServerStats
}
/** What the line shows (none — no line: no server in front, or it does not tell its figures). */
export const shownServer = computed<ShownServer | undefined>(() => {
  const s = front.value
  const now = s && stats.value[s.id]
  return s && now !== null ? { id: s.id, address: s.host, stats: now } : undefined
})

/** How many readings the graph keeps. */
const GRAPH = 30
/** The processor's last readings, % (of the server in front: another one — begun anew). */
export const cpuHistory = shallowRef<number[]>([])
watch(frontId, () => (cpuHistory.value = []))
watch(
  () => (frontId.value ? stats.value[frontId.value] : undefined),
  (s) => s?.cpu !== undefined && (cpuHistory.value = [...cpuHistory.value, s.cpu].slice(-GRAPH)),
)

/** A figure's details are good for this long (opened again at once — not asked again). */
const FRESH_MS = 5000
const asked = new Map<string, { at: number; answer: Promise<MetricDetail> }>()
/** More about a figure (just asked — the same answer; failed — asked anew the next time). */
export function serverDetail(id: string, metric: ServerMetricId): Promise<MetricDetail> {
  const key = `${id}/${metric}`
  const had = asked.get(key)
  if (had && Date.now() - had.at < FRESH_MS) return had.answer
  const answer = window.qa.ssh('statsDetail', id, metric).catch((e: unknown) => {
    asked.delete(key)
    throw new Error(remoteError(e))
  })
  asked.set(key, { at: Date.now(), answer })
  return answer
}
