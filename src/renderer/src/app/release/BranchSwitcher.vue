<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { filterChoices } from '@shared/releaseGit'
import { formatDateTime } from '@shared/releaseView'
import Icon from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import { refreshCurrentBranch, rs } from '../../lib/releaseStore'
import { changeBlocked, switchBranch } from './releaseActions'

/**
 * The open branch and the way to another one: every branch of the repository with a search (the list of the release
 * below filters itself and does not matter here). When the branch cannot be changed, the menu says why.
 */
const SHOWN = 100

const open = ref(false)
const q = ref('')
const at = ref(0)
const btn = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
/** The project's own branches (its settings) stay at the top, whatever is newer. */
const pinned = computed(() => [rs.devBranch, rs.mainBranch])
const found = computed(() => filterChoices(rs.choices, q.value, pinned.value))
const shown = computed(() => found.value.slice(0, SHOWN))
/** The first of the rest, when the pinned ones are above it: a line goes before it. */
const restAt = computed(() => shown.value.findIndex((c) => !pinned.value.includes(c.name)))
const dirty = computed(() => rs.working.hasStaged || rs.working.hasUnstaged)

async function toggle(): Promise<void> {
  open.value = !open.value
  if (!open.value) return
  q.value = ''
  at.value = 0
  // the folder may have been changed in an editor meanwhile
  refreshCurrentBranch()
  await nextTick()
  input.value?.focus({ preventScroll: true })
}
function pick(name: string | undefined): void {
  if (!name || changeBlocked.value) return
  open.value = false
  if (name !== rs.working.current) switchBranch(name)
}
function move(by: number): void {
  const n = shown.value.length
  if (n) at.value = (at.value + by + n) % n
}
/** The list's keys: ↑ ↓ move round it, Enter opens the branch. */
const LIST_KEYS: Record<string, () => void> = {
  ArrowDown: () => move(1),
  ArrowUp: () => move(-1),
  Enter: () => pick(shown.value[at.value]?.name),
}
function onKey(e: KeyboardEvent): void {
  if (!Object.hasOwn(LIST_KEYS, e.key)) return
  LIST_KEYS[e.key]()
  e.preventDefault()
}
</script>

<template>
  <button ref="btn" class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:min-w-0 tw:max-w-360 tw:px-10 tw:border tw:border-line-field tw:rounded-(--rad-sm) tw:bg-field tw:text-text tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:bg-hover tw:[&.on]:border-accent-line" :class="{ on: open }" :title="dirty ? 'Текущая ветка. Точка — есть незакоммиченные изменения' : 'Текущая ветка — нажмите, чтобы перейти на другую'" @mousedown.prevent @click="toggle">
    <Icon class="tw:flex-none" name="branch" :size="13" />
    <span class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:font-data tw:text-[12px]">{{ rs.working.current || 'нет ветки' }}</span>
    <i v-if="dirty" class="tw:flex-none tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-warn"></i>
    <Icon class="tw:flex-none" name="chevronDown" :size="11" />
  </button>
  <Popover v-slot="{ room }" v-model:open="open" :anchor="btn" :width="420" align-left :chrome="60" max-height="none" class="tw:flex tw:flex-col tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:overflow-hidden" @keydown="onKey">
    <div class="tw:flex tw:items-center tw:gap-8 tw:py-8 tw:px-10 tw:border-b tw:border-b-border tw:text-muted">
      <Icon name="search" :size="13" />
      <input ref="input" v-model="q" class="tw:flex-1 tw:min-w-0 tw:p-0 tw:border-0 tw:outline-none tw:bg-transparent" placeholder="Найти ветку: номер задачи, часть названия" spellcheck="false" @input="at = 0" />
      <span class="tw:flex-none tw:font-data tw:text-[11px]">{{ found.length }}</span>
    </div>
    <p v-if="changeBlocked" class="tw:m-0 tw:py-8 tw:px-10 tw:border-b tw:border-b-border tw:text-warn tw:text-[12px]">{{ changeBlocked }}</p>
    <div class="tw:overflow-y-auto tw:p-4" :style="{ maxHeight: `${Math.min(room, 420)}px` }">
      <template v-for="(c, i) in shown" :key="c.name">
      <div v-if="i && i === restAt" class="tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
      <button class="tw:flex tw:items-center tw:gap-8 tw:w-full tw:py-5 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12px] tw:text-left tw:whitespace-nowrap tw:[&.cur]:bg-hover tw:disabled:opacity-50" :class="{ cur: i === at }" :disabled="!!changeBlocked" :title="c.name" @mousemove="at = i" @click="pick(c.name)">
        <Icon class="tw:flex-none" :class="c.name === rs.working.current ? 'tw:text-accent-fg' : 'tw:opacity-0'" name="check" :size="12" />
        <span class="tw:flex-1 tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:font-data tw:text-[11.5px]">{{ c.name }}</span>
        <span v-if="!c.local" class="tw:flex-none tw:text-muted tw:text-[10.5px]" title="Локальной ветки ещё нет — она появится при переходе">на сервере</span>
        <span class="tw:flex-none tw:text-muted tw:font-data tw:text-[10.5px]">{{ formatDateTime(c.date).slice(0, 10) }}</span>
      </button>
      </template>
      <p v-if="!rs.choices.length" class="tw:m-10 tw:text-muted tw:text-[12px]">Читаем ветки…</p>
      <p v-else-if="!found.length" class="tw:m-10 tw:text-muted tw:text-[12px]">Не найдено. Если ветка новая — обновите данные с сервера</p>
      <p v-else-if="found.length > SHOWN" class="tw:my-6 tw:mx-10 tw:text-muted tw:text-[11.5px]">Показаны {{ SHOWN }} последних — уточните поиск</p>
    </div>
  </Popover>
</template>
