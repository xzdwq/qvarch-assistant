import { computed, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { latestLoad } from '@shared/latestLoad'
import { remoteError } from '@shared/remoteError'
import { askedOf, lineGroups } from '@shared/search/lineGroups'
import { liveRow, type LiveHit, type LiveInto } from '@shared/search/liveRows'
import { actionRow, filledRow, givenGroup, planAsk, planGroups, spokenGroups, valueGroup, type ActionBench } from '@shared/search/planRows'
import { askFor, once, recentGroups, resultGroups, type SearchGroup, type SearchLabel } from '@shared/search/rows'
import type { FeatureHit } from '@shared/things/feature'
import { FIND_LIMIT, splitThingId, type AppKnown, type FindAsk, type FindResult } from '@shared/things/thing'
import { thingKind } from '@shared/things/things'
import { valueType } from '@shared/values/values'
import { FEATURE_GRAPH } from './features/appFeatures'
import { LIVE_SOURCES } from './live/liveSources'

const LIVE_MIN = 2
/** What the app's search answered, and to what labels. */
interface Answer {
  held: string
  labels: readonly SearchLabel[]
  text: string
  result?: FindResult
  known?: AppKnown
}
/** A live source asked: with what words, and where its rows stand. */
interface LiveAsk {
  id: string
  query: string
  under: boolean
}

/** What the line asks — the app's search, the live sources, the actions — and the rows made of the answers. */
export function useSearchAnswers(text: Ref<string>, labels: Ref<SearchLabel[]>, recent: Ref<string[]>, bench: ComputedRef<ActionBench>) {
  const answer = shallowRef<Answer>()
  const live = shallowRef<{ key: string; hits: ReadonlyMap<string, LiveHit[]> }>({ key: '', hits: new Map() })
  const failed = ref('')
  /** The question the answer is to. */
  const answered = ref('')

  const plan = computed(() => labels.value[labels.value.length - 1]?.plan)
  const need = computed(() => plan.value && planAsk(plan.value, bench.value))
  const held = computed(() => labels.value.map((l) => l.id).join('\n'))

  // ---------- the app's search: one question at a time, only the last one's answer is shown ----------
  const asked = computed((): FindAsk | undefined => {
    if (!plan.value) return askFor(text.value, labels.value)
    const thing = need.value && valueType(need.value.type).thing
    return thing ? { query: text.value.trim(), within: [`kind:${thing}`], limit: FIND_LIMIT.max } : undefined
  })
  const question = computed(() => JSON.stringify([held.value, text.value.trim(), asked.value ?? (plan.value ? '' : recent.value)]))
  const read = latestLoad({
    key: () => question.value,
    read: async (): Promise<Answer> => {
      const of = { held: held.value, labels: labels.value, text: text.value }
      if (asked.value) return { ...of, result: await window.qa.appFind(asked.value) }
      return plan.value ? of : { ...of, known: await window.qa.appKnown([...recent.value]) }
    },
    take: (a) => {
      answer.value = a
      failed.value = ''
      answered.value = question.value
    },
  })

  // ---------- the live sources ----------
  function liveAsksNow(): LiveAsk[] {
    const query = text.value.trim()
    return LIVE_SOURCES.flatMap((s): LiveAsk[] => {
      if (plan.value) return need.value?.type === s.gives ? [{ id: s.id, query, under: false }] : []
      const home = s.home ? FEATURE_GRAPH.get(s.home) : undefined
      if (labels.value.length) return labels.value.length === 1 && home?.id === labels.value[0].id ? [{ id: s.id, query, under: true }] : []
      const inHome = home && query ? askedOf(home, query) : undefined
      if (inHome !== undefined) return [{ id: s.id, query: inHome, under: true }]
      return s.everywhere && query.length >= LIVE_MIN ? [{ id: s.id, query, under: false }] : []
    })
  }
  const liveAsks = computed(liveAsksNow)
  const liveKey = computed(() => JSON.stringify([held.value, liveAsks.value]))
  const readLive = latestLoad({
    key: () => liveKey.value,
    read: async () => {
      // (one that fails — nothing of it)
      const found = await Promise.all(liveAsks.value.map(async (a) => [a.id, await LIVE_SOURCES.find((s) => s.id === a.id)!.find(a.query).catch(() => [])] as const))
      return new Map(found)
    },
    take: (hits) => (live.value = { key: liveKey.value, hits }),
  })
  function liveOf(under: boolean): SearchGroup[] {
    if (live.value.key !== liveKey.value) return []
    const into: LiveInto | undefined = plan.value && need.value ? { plan: plan.value, ask: need.value } : undefined
    return LIVE_SOURCES.flatMap((s) => {
      const hits = liveAsks.value.some((a) => a.id === s.id && a.under === under) ? (live.value.hits.get(s.id) ?? []) : []
      return hits.length ? [{ key: s.id, title: s.title, rows: hits.map((h) => liveRow(s, h, bench.value, into)) }] : []
    })
  }

  /** The function whose own is shown: the label, or the one named. */
  const homeId = computed(() => LIVE_SOURCES.find((s) => liveAsks.value.some((a) => a.under && a.id === s.id))?.home ?? '')

  // ---------- the rows ----------
  const actionOf = (of: readonly SearchLabel[], words: string) => (f: FeatureHit) => actionRow(splitThingId(f.id).key, of, bench.value, { key: f.id, place: f.place, text: words })
  function found(): SearchGroup[] {
    const a = answer.value
    if (!a) return []
    return a.result ? resultGroups(a.result, a.labels, actionOf(a.labels, a.text)) : recentGroups(recent.value, a.known ?? { things: [], features: [] }, actionOf([], ''))
  }
  /** The things a chain's value may be. */
  function thingPicks(): SearchGroup[] {
    const a = answer.value
    const p = plan.value
    const ask = need.value
    if (!p || !ask || a?.held !== held.value) return []
    return (a.result?.groups ?? []).map((g) => ({ key: g.kind, title: thingKind(g.kind).many, rows: g.hits.map((h) => ({ key: h.id, icon: thingKind(h.kind).icon, title: h.title, hint: '', place: '', ...filledRow(p, ask, splitThingId(h.id).key, bench.value) })) }))
  }
  const groups = computed((): SearchGroup[] => {
    if (plan.value) return once([...planGroups(plan.value, text.value, bench.value), ...thingPicks(), ...liveOf(false)], new Set())
    const typed = labels.value.length ? '' : text.value
    const value = typed ? valueGroup(typed, bench.value) : undefined
    return lineGroups(
      { found: found(), value: value?.group, valueFirst: value?.first, given: givenGroup(labels.value, text.value, bench.value), ...(typed ? spokenGroups(typed, bench.value) : {}), homes: { of: homeId.value, groups: liveOf(true) }, live: liveOf(false) },
      labels.value,
    )
  })

  async function load(): Promise<void> {
    void readLive()
    try {
      await read()
    } catch (e) {
      answer.value = undefined
      failed.value = remoteError(e)
      answered.value = question.value
    }
  }
  watch([question, liveKey], () => void load())
  void load()

  return {
    plan,
    question,
    groups,
    failed,
    behind: computed(() => !!answer.value?.result?.behind),
    /** Asked, and answered by all. */
    isSettled: computed(() => answered.value === question.value && live.value.key === liveKey.value),
    /** The last words' answer waited for (what the live sources give — only when there is nothing else). */
    settle: async () => {
      if (answered.value !== question.value) await load()
      if (!groups.value.length) await readLive()
    },
  }
}
