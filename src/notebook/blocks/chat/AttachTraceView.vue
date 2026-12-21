<script setup lang="ts">
/**
 * What an agent did for its answer, folded under it in one line: how many steps, which tools, how many failed. Opened —
 * a row a step (done / failed), a click on one — what it was called with and what came back.
 */
import { computed, ref } from 'vue'
import type { TraceLine } from '@shared/agent/agentLoop'
import { traceSummary } from '@shared/agent/docAi'
import Icon from '@renderer/components/Icon.vue'

const props = defineProps<{ data: unknown }>()
const lines = computed(() => (Array.isArray(props.data) ? (props.data as TraceLine[]).filter((l) => l && typeof l.tool === 'string') : []))
const sum = computed(() => traceSummary(lines.value))
const open = ref(false)
/** The step shown whole (its index). */
const shown = ref<number>()
</script>

<template>
  <div v-if="lines.length" class="tw:mt-3 tw:min-w-0">
    <button class="tw:flex tw:items-center tw:gap-5 tw:max-w-full tw:h-20 tw:py-0 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-white/4 tw:text-muted tw:text-[11px] tw:whitespace-nowrap tw:hover:text-text" :title="open ? 'Свернуть шаги' : 'Что ИИ сделал для ответа'" @click="open = !open">
      <Icon :name="open ? 'chevronDown' : 'chevronRight'" :size="11" class="tw:flex-none" />
      <span class="tw:flex-none">{{ sum.count }}</span>
      <span class="tw:min-w-0 tw:truncate tw:font-data">{{ sum.tools }}</span>
      <span v-if="sum.failed" class="tw:flex-none tw:text-down-fg">· ошибок: {{ sum.failed }}</span>
    </button>
    <ol v-if="open" class="tw:m-0 tw:mt-3 tw:p-0 tw:list-none tw:flex tw:flex-col tw:gap-1 tw:text-[11px] tw:font-data tw:text-text-2">
      <li v-for="(l, i) in lines" :key="i" class="tw:min-w-0">
        <button class="tw:flex tw:items-center tw:gap-5 tw:w-full tw:min-w-0 tw:h-20 tw:py-0 tw:px-4 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-inherit tw:hover:bg-white/5" @click="shown = shown === i ? undefined : i">
          <Icon :name="l.ok ? 'check' : 'x'" :size="10" class="tw:flex-none" :class="l.ok ? 'tw:text-up-fg' : 'tw:text-down-fg'" />
          <b class="tw:flex-none tw:font-semibold">{{ l.tool }}</b>
          <span class="tw:min-w-0 tw:truncate tw:text-muted">{{ l.args }}</span>
        </button>
        <div v-if="shown === i" class="tw:flex tw:flex-col tw:gap-3 tw:my-2 tw:ml-15 tw:py-5 tw:px-8 tw:rounded-r2 tw:bg-bg/60 tw:whitespace-pre-wrap tw:break-all">
          <span><span class="tw:text-dim">аргументы: </span>{{ l.args || '—' }}</span>
          <span :class="{ 'tw:text-down-fg': !l.ok }"><span class="tw:text-dim">{{ l.ok ? 'ответ: ' : 'ошибка: ' }}</span>{{ l.result || '—' }}</span>
        </div>
      </li>
    </ol>
  </div>
</template>
