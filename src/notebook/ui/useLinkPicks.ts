import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { LinkPick } from '@nb/linkSources/linkSource'
import { findLinks } from '@nb/linkSources/linkSourceViews'

/** A group of the picker: its title, icon and things. */
export interface PickGroup {
  key: string
  title: string
  icon: string
  picks: LinkPick[]
}

/** The things each group shows (an empty query — the first of them). */
const PER_GROUP = 10
/** A moment after typing stops before the sources are asked. */
const DEBOUNCE_MS = 150

/**
 * What a list's picker offers while it is open: the groups of the sources of links for the query (asked a moment
 * after typing stops; an answer to an older query is dropped), `extra` groups before them; what the list has
 * already — not offered. One pick is current (↑ ↓ move it; none — Enter takes the typed text).
 */
export function useLinkPicks(query: Ref<string>, open: Ref<boolean>, taken: () => readonly string[], extra: (q: string) => PickGroup[]) {
  const found = shallowRef<PickGroup[]>([])
  let seq = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    [query, open],
    ([q, on]) => {
      clearTimeout(timer)
      if (!on) return void seq++
      const my = ++seq
      timer = setTimeout(async () => {
        const groups = await findLinks(q.trim(), PER_GROUP)
        if (my === seq) found.value = groups.map((g) => ({ key: g.source.id, title: g.source.title, icon: g.source.icon, picks: g.picks }))
      }, DEBOUNCE_MS)
    },
    { immediate: true },
  )
  const groups = computed<PickGroup[]>(() => {
    const have = new Set(taken())
    const linked = new Set(found.value.flatMap((g) => g.picks.map((p) => p.item)))
    // (a value other notes have that a source offers too — once, in the source's group)
    const own = extra(query.value.trim()).map((g) => ({ ...g, picks: g.picks.filter((p) => !linked.has(p.item)).slice(0, PER_GROUP) }))
    return [...own, ...found.value].map((g) => ({ ...g, picks: g.picks.filter((p) => !have.has(p.item)) })).filter((g) => g.picks.length)
  })
  const flat = computed(() => groups.value.flatMap((g) => g.picks))
  const current = ref(-1)
  watch(flat, () => (current.value = -1))
  /** The current pick moved by `step` (from none: ↓ — the first, ↑ — the last). */
  function move(step: 1 | -1): void {
    const n = flat.value.length
    if (n) current.value = current.value < 0 ? (step > 0 ? 0 : n - 1) : (current.value + step + n) % n
  }
  const currentPick = computed(() => flat.value[current.value])
  return { groups, flat, current, currentPick, move }
}
