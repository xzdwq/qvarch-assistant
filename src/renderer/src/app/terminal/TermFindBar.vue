<script setup lang="ts">
import Icon from '../../components/Icon.vue'
import { termLayout } from '../../lib/terminal'
import { useTermView } from './termViewContext'

/**
 * The search over the terminals (one for both panes): the text, whose terminal is searched (when there are two), the
 * count, the case, expressions, up / down, ×. It lies over the output: the shells keep their size.
 */
const { query, input, label, problem, where, found, closeFind, step } = useTermView().find

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    return closeFind()
  }
  if (e.key !== 'Enter' || e.isComposing) return
  e.preventDefault()
  step(e.shiftKey ? 'down' : 'up')
}
const btn =
  'tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:font-data tw:text-[11.5px] tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg'
</script>

<template>
  <div class="tfind tw:absolute tw:top-80 tw:right-24 tw:z-10 tw:flex tw:items-center tw:gap-2 tw:h-34 tw:max-w-[calc(100%-48px)] tw:py-0 tw:pr-5 tw:pl-10 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:whitespace-nowrap" @keydown="onKey">
    <Icon name="search" :size="13" class="tw:flex-none tw:text-muted" />
    <input
      :ref="(el) => (input = (el as HTMLInputElement | null) ?? undefined)"
      v-model="query.text"
      class="tw:flex-[0_1_200px] tw:w-200 tw:min-w-60 tw:h-24 tw:py-0 tw:px-8 tw:ml-4 tw:rounded-r2 tw:text-[12.5px] tw:[&.bad]:border-down"
      :class="{ bad: problem }"
      :title="problem"
      placeholder="Найти в выводе"
      spellcheck="false"
    />
    <span v-if="termLayout.panes.length > 1" class="tw:flex-[0_1_auto] tw:min-w-0 tw:max-w-120 tw:truncate tw:pl-6 tw:text-accent-fg tw:text-[11.5px]" :title="`Поиск в терминале «${where}» — перейдите в другой, и поиск перейдёт туда`">{{ where }}</span>
    <span class="tw:flex-none tw:min-w-60 tw:px-6 tw:font-data tw:text-[11.5px]" :class="query.text && !found.count ? 'tw:text-down-fg' : 'tw:text-muted'" :title="problem">{{ label }}</span>
    <button :class="[btn, { on: query.matchCase }]" :aria-pressed="query.matchCase" title="Учитывать регистр" @click="query.matchCase = !query.matchCase">Aa</button>
    <button :class="[btn, { on: query.regex }]" :aria-pressed="query.regex" title="Регулярное выражение" @click="query.regex = !query.regex"><Icon name="regex" :size="13" /></button>
    <button :class="btn" :disabled="!found.count" title="Выше, более ранний вывод (Enter)" @click="step('up')"><Icon name="chevronDown" :size="14" class="tw:rotate-180" /></button>
    <button :class="btn" :disabled="!found.count" title="Ниже, более поздний вывод (Shift+Enter)" @click="step('down')"><Icon name="chevronDown" :size="14" /></button>
    <button :class="btn" title="Закрыть (Esc)" @click="closeFind"><Icon name="x" :size="13" /></button>
  </div>
</template>
