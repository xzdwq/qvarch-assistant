import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { withoutWords } from '@shared/actions/plan'
import { askTitle, planLabel, sureGroup, type ActionBench } from '@shared/search/planRows'
import { rowsOf, stepRow, type SearchLabel, type SearchRow } from '@shared/search/rows'
import { folderOfRow, seenRows } from '@shared/search/tree'
import type { PublicSettings } from '@shared/types'
import { storedRef } from '../../lib/storedRef'
import { SETTING_FIELDS } from '../settings/settingFields'
import { shownValue } from '../settings/settingRun'
import { withStores } from '../settings/settingStores'
import { APP_ACTIONS, appAction } from './actions/appActions'
import { useSearchAnswers } from './useSearchAnswers'
import { useSearchPicks } from './useSearchPicks'

/** What was opened last (the window's own: the line is gone as something opens, before a ref of its would be kept). */
const recent = storedRef<string[]>('qa.search.recent', [])

/** The settings as they are now: their variants say which is set. */
function useSettingsNow() {
  const settings = shallowRef<PublicSettings>()
  void window.qa.getSettings().then((s) => (settings.value ??= s))
  onScopeDispose(window.qa.onSettings((s) => (settings.value = s)))
  return (id: string) => {
    const f = SETTING_FIELDS.find((x) => x.id === id)
    return f && settings.value && shownValue(f, withStores(settings.value))
  }
}

/** What the line asks and gets: the labels, the words, the rows found, the one picked and what picking does. */
export function useSearch(done: () => void) {
  const text = ref('')
  const labels = ref<SearchLabel[]>([])
  const settingNow = useSettingsNow()
  const bench = computed((): ActionBench => ({ all: APP_ACTIONS, get: appAction, now: settingNow }))
  const answers = useSearchAnswers(text, labels, recent, bench)

  // ---------- the labels ----------
  /** The way in: what the line was before each label it was led to by, to be gone back to. */
  let trail: Array<{ labels: SearchLabel[]; text: string; at?: string; now: SearchLabel[] }> = []
  /** (a chain stands alone: what the search was held to is in it already) */
  function addLabel(label: SearchLabel): void {
    const before = { labels: labels.value, text: text.value, at: current.value?.key }
    if (label.plan) labels.value = [label]
    else if (!labels.value.some((l) => l.id === label.id)) labels.value = [...labels.value, label]
    if (!label.keepsWords) text.value = ''
    trail.push({ ...before, now: labels.value })
  }
  /** Out of the last label: the line as it was before it (made another way — it is only taken off); none — false. */
  function back(): boolean {
    if (!labels.value.length) return false
    const last = trail.pop()
    if (last?.now !== labels.value) {
      trail = []
      dropLabel()
      return true
    }
    labels.value = last.labels
    text.value = last.text
    // (the question changed — the row picked is let go of first)
    void nextTick(() => (at.value = last.at))
    return true
  }
  /** One taken off (none named — the last; of a chain — its last step). */
  function dropLabel(id?: string): void {
    const last = labels.value[labels.value.length - 1]
    if (!id && last?.plan && last.plan.length > 1) labels.value = [planLabel(last.plan.slice(0, -1), appAction)]
    else labels.value = labels.value.filter((l) => l.id !== (id ?? last?.id))
  }

  /** What the words made is made: they are gone, from the field and from a chain held as a label. */
  async function renew(): Promise<void> {
    text.value = ''
    labels.value = labels.value.flatMap((l) => {
      const plan = l.plan && withoutWords(l.plan, appAction)
      return l.plan === plan ? [l] : plan ? [planLabel(plan, appAction)] : []
    })
    await nextTick()
  }

  // ---------- the rows, the one picked and the variant in it ----------
  /** The folders opened. */
  const opened = ref<ReadonlySet<string>>(new Set())
  function fold(key: string): void {
    const next = new Set(opened.value)
    if (!next.delete(key)) next.add(key)
    opened.value = next
  }
  const picks = useSearchPicks({ recent, addLabel, fold, renew, done })
  const groups = computed(() => (picks.unsure.value ? [sureGroup(picks.unsure.value, bench.value)] : answers.groups.value.map((g) => ({ ...g, rows: seenRows(g.rows, opened.value) }))))
  const rows = computed(() => rowsOf(groups.value))
  /** The row picked, by its key (none — the first); the variant moved to in a row. */
  const at = ref<string>()
  const variant = ref<{ row: string; i: number }>()
  const current = computed(() => stepRow(rows.value, at.value, 0))
  const variantOf = (r: SearchRow): number => (variant.value?.row === r.key ? variant.value.i : (r.start ?? 0))
  watch(answers.question, () => {
    at.value = undefined
    variant.value = undefined
  })
  watch([text, labels], picks.clear)

  function step(by: number): void {
    const was = current.value
    const next = stepRow(rows.value, at.value, by)
    // (a grid: the same column of the next row)
    if (was?.choices && next?.choices && !was.title && !next.title) variant.value = { row: next.key, i: Math.min(variantOf(was), next.choices.length - 1) }
    at.value = next?.key
  }
  /** What is led to by a row: a label not held yet, words to go on with. */
  const isLed = (r: SearchRow): boolean => r.fill !== undefined || (!!labelOf(r) && !labels.value.some((l) => l.id === labelOf(r)!.id))
  function goInto(r: SearchRow): boolean {
    if (!isLed(r)) return false
    if (r.fill !== undefined) text.value = r.fill
    else addLabel(labelOf(r)!)
    return true
  }
  /** Along the row picked: its variants, a folder opened and shut, out of it to its own folder; else on from it and back; nothing such — false. */
  function along(by: 1 | -1): boolean {
    const r = current.value
    return (!!r && alongRow(r, by)) || (by > 0 ? !!r && goInto(r) : !text.value && back())
  }
  function alongRow(r: SearchRow, by: 1 | -1): boolean {
    if (r.choices) {
      const i = variantOf(r) + by
      if (i < 0 || i >= r.choices.length) return by > 0
      variant.value = { row: r.key, i }
      return true
    }
    const isOpen = opened.value.has(r.key)
    if (r.folder && isOpen === by < 0) {
      fold(r.key)
      return true
    }
    const out = by < 0 ? folderOfRow(rows.value, r.key) : undefined
    if (out) at.value = out.key
    return !!out
  }
  const pick = (r: SearchRow | undefined, i = r && variantOf(r)): Promise<void> => {
    if (r?.choices && i !== undefined) variant.value = { row: r.key, i }
    const v = i === undefined ? undefined : r?.choices?.[i]
    return picks.pick(r && { key: r.key, pick: v?.pick ?? r.pick, label: v?.label ?? r.label })
  }
  const labelOf = (r: SearchRow | undefined): SearchLabel | undefined => r && (r.choices?.[variantOf(r)]?.label ?? r.label)
  /** The row picked now; typed and entered at once — the last words' answer waited for first. */
  async function settled(): Promise<SearchRow | undefined> {
    if (!picks.unsure.value) await answers.settle()
    return current.value
  }

  return {
    text,
    labels,
    groups,
    current,
    variantOf,
    labelOf,
    isOpen: (r: SearchRow) => opened.value.has(r.key),
    behind: answers.behind,
    busy: picks.busy,
    said: picks.said,
    error: computed(() => picks.wrong.value || answers.failed.value),
    /** What the field asks for. */
    asks: computed(() => (answers.plan.value ? askTitle(answers.plan.value, bench.value) : labels.value.length ? 'Искать внутри' : 'Найти, создать, открыть, настроить…')),
    /** Asked, and nothing at all found. */
    nothing: computed(() => !!(text.value.trim() || (labels.value.length && !answers.plan.value)) && answers.isSettled.value && !rows.value.length && !answers.failed.value),
    step,
    along,
    point: (row: SearchRow) => void (at.value = row.key),
    pick,
    enter: async () => pick(await settled()),
    /** On from the row picked: it becomes a label, or words to go on with. */
    narrow: async (row?: SearchRow) => {
      const r = row ?? (await settled())
      if (r) goInto(r)
    },
    isLed,
    dropLabel,
    stop: picks.stop,
  }
}
