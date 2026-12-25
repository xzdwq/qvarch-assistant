<script setup lang="ts">
/**
 * An agent's work, a row an item: its reasoning, its words between the tools, each tool (going on, done, failed). A
 * click on a row — the whole of it. `live` — the turn goes on: its latest reasoning is open by itself.
 */
import { computed, ref } from 'vue'
import type { WorkItem, WorkState } from '@shared/agent/workFeed'
import Icon from '@renderer/components/Icon.vue'

const props = defineProps<{ items: readonly WorkItem[]; live?: boolean }>()

const STATE: Record<WorkState, { icon: string; cls: string; title: string }> = {
  run: { icon: 'clock', cls: 'tw:text-accent-fg', title: 'Выполняется' },
  ok: { icon: 'check', cls: 'tw:text-up-fg', title: 'Готово' },
  fail: { icon: 'x', cls: 'tw:text-down-fg', title: 'Ошибка' },
}
const latestThought = computed(() => (props.live ? props.items.findLast((i) => i.kind === 'thought')?.id : undefined))
/** The rows the person opened or folded (the others — as they are by themselves). */
const turned = ref(new Map<number, boolean>())
const isOpen = (i: WorkItem) => turned.value.get(i.id) ?? i.id === latestThought.value
const toggle = (i: WorkItem) => (turned.value = new Map(turned.value).set(i.id, !isOpen(i)))
const secs = (ms: number) => (ms < 1000 ? `${ms} мс` : `${(ms / 1000).toFixed(1)} с`)
</script>

<template>
  <ol class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-col tw:gap-1 tw:min-w-0 tw:text-[11px] tw:text-text-2">
    <li v-for="i in items" :key="i.id" class="tw:min-w-0">
      <button class="tw:flex tw:items-center tw:gap-5 tw:w-full tw:min-w-0 tw:h-20 tw:py-0 tw:px-4 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-inherit tw:whitespace-nowrap tw:hover:bg-wash/5" :title="isOpen(i) ? 'Свернуть' : 'Показать целиком'" @click="toggle(i)">
        <template v-if="i.kind === 'tool'">
          <Icon :name="STATE[i.state].icon" :size="10" class="tw:flex-none" :class="STATE[i.state].cls" :title="STATE[i.state].title" />
          <b class="tw:flex-none tw:font-data tw:font-semibold">{{ i.tool }}</b>
          <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:font-data tw:text-muted">{{ i.text }}</span>
        </template>
        <template v-else>
          <Icon :name="i.kind === 'thought' ? 'sparkles' : 'pencil'" :size="10" class="tw:flex-none tw:text-muted" />
          <span class="tw:flex-none tw:text-muted">{{ i.kind === 'thought' ? 'Рассуждение' : 'Пояснение' }}</span>
          <span class="tw:flex-1 tw:min-w-0 tw:truncate" :class="{ 'tw:invisible': isOpen(i) }">{{ i.text }}</span>
        </template>
        <span v-if="i.ms !== undefined" class="tw:flex-none tw:font-data tw:text-dim">{{ secs(i.ms) }}</span>
      </button>
      <div v-if="isOpen(i)" class="tw:flex tw:flex-col tw:gap-3 tw:max-h-260 tw:my-2 tw:ml-15 tw:py-5 tw:px-8 tw:overflow-y-auto tw:rounded-r2 tw:bg-bg/60 tw:whitespace-pre-wrap tw:wrap-anywhere tw:select-text">
        <template v-if="i.kind === 'tool'">
          <span class="tw:font-data"><span class="tw:text-dim">аргументы: </span>{{ i.text || '—' }}</span>
          <span v-if="i.state !== 'run'" class="tw:font-data" :class="{ 'tw:text-down-fg': i.state === 'fail' }"><span class="tw:text-dim">{{ i.state === 'fail' ? 'ошибка: ' : 'ответ: ' }}</span>{{ i.result || '—' }}</span>
        </template>
        <template v-else>{{ i.text }}</template>
      </div>
    </li>
  </ol>
</template>
