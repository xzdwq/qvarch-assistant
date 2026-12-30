<script lang="ts">
/** The last outside ask handled (the section comes and goes; the ask must not come back with it). */
let focusSeen = 0
</script>

<script setup lang="ts">
import { VIEW_TAB } from '@renderer/lib/tabLook'
import { computed, ref, watch } from 'vue'
import type { PublicSettings } from '@shared/types'
import { askWorkTab } from '@renderer/lib/screenAsk'
import { WORK_TABS } from './workTabs'
import { workTabViewOf } from './workTabViews'

/**
 * Моя работа: its tabs are modules (work/tabs/<id>: tab.ts says what it is, view.ts — its screen) — the week and the
 * day in one place, a filtered list, the analytics, the calendar, Jira.
 */
const props = defineProps<{ settings: PublicSettings; focus?: { day: string; entryId?: string; n: number } }>()
const emit = defineEmits<{ settings: [] }>()
/** The tab of the day's board — where a day asked for is shown. */
const BOARD_TAB = 'work'
const KEY = 'qa.work.tab'
/** The tab open last time (the first one when unknown — gone since, say). */
const read = (): string => {
  const first = WORK_TABS[0]?.id ?? BOARD_TAB
  try {
    const v = localStorage.getItem(KEY)
    return WORK_TABS.find((t) => t.id === v)?.id ?? first
  } catch {
    return first
  }
}
const tab = ref(read())
watch(tab, (v) => {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    // fine
  }
})
/** A day (a block on it) opened from here or from outside: Работа shows it — the block picked on the timeline. */
const boardFocus = ref<{ day: string; entryId?: string; n: number }>()
let n = 0
const open = (day: string, entryId?: string) => {
  boardFocus.value = { day, entryId, n: ++n }
  tab.value = BOARD_TAB
}
// the ask is taken once: Работа is made anew each time its tab is opened, and an old ask must not pull it back to
// that day over the one chosen there since (the board remembers its own day)
watch(tab, (t) => t !== BOARD_TAB && (boardFocus.value = undefined))
// a day asked for from outside — once: coming back to the section later keeps what was chosen here
watch(
  () => props.focus?.n,
  (n) => {
    if (!props.focus || !n || n <= focusSeen) return
    focusSeen = n
    open(props.focus.day, props.focus.entryId)
  },
  { immediate: true },
)
askWorkTab.taken((id) => (tab.value = id))
/** The open tab's screen with what it is given. */
const shown = computed(() => {
  const v = workTabViewOf(tab.value)
  return { view: v.view, attrs: v.bind({ settings: props.settings, focus: boardFocus.value, open, openSettings: () => emit('settings') }) }
})
</script>

<template>
  <div class="work tw:flex tw:flex-col tw:h-full tw:min-h-0">
    <div class="wtabs tw:flex-none tw:flex tw:gap-0 tw:py-0 tw:px-14 tw:border-b tw:border-b-border">
      <button class="tw:relative tw:h-34 tw:py-0 tw:px-14 tw:border-0 tw:rounded-none tw:bg-transparent tw:font-data tw:text-[11px] tw:font-semibold tw:tracking-[0.08em] tw:uppercase tw:hover:bg-transparent" v-for="t in WORK_TABS" :key="t.id" :class="[VIEW_TAB, { on: tab === t.id }]" @click="tab = t.id">{{ t.label }}</button>
    </div>
    <component :is="shown.view" :key="tab" class="wbody tw:flex-1 tw:[&&]:min-h-0" v-bind="shown.attrs" />
  </div>
</template>
