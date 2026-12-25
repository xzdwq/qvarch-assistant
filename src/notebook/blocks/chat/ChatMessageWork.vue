<script setup lang="ts">
/**
 * What an agent did for its answer, folded under it in one line: how long it reasoned, how many steps, which tools,
 * how many failed. Opened — its steps. The message carries the tools (everyone sees them); the reasoning comes from
 * the turn's record, on the computer of the AI's owner only.
 */
import { computed, ref, shallowRef } from 'vue'
import type { TraceLine } from '@shared/agent/agentLoop'
import { traceSummary } from '@shared/agent/docAi'
import { itemsOfTrace, itemsShown, thoughtFor, type WorkItem } from '@shared/agent/workFeed'
import type { ChatMessage } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import { useChatPort } from './chatPort'
import ChatWorkItems from './ChatWorkItems.vue'

const props = defineProps<{ m: ChatMessage }>()
const work = useChatPort().work
const shown = computed(() => work?.shownIn(props.m.room) ?? 'tools')
const lines = computed(() => {
  const data = props.m.attach?.kind === 'trace' ? props.m.attach.data : undefined
  return Array.isArray(data) ? (data as TraceLine[]).filter((l) => l && typeof l.tool === 'string') : []
})
/** The turn's record says more than the message (asked for only where all of the work is shown). */
const memo = computed(() => (shown.value === 'all' ? work?.turnOf(props.m) : undefined))
const sum = computed(() => traceSummary(lines.value))
const open = ref(false)
/** The steps of the record (none — not read yet, or gone from this computer: the message's own then). */
const recorded = shallowRef<WorkItem[]>()
const items = computed(() => itemsShown(recorded.value ?? itemsOfTrace(lines.value), shown.value))
async function toggle(): Promise<void> {
  open.value = !open.value
  if (open.value && memo.value && !recorded.value) recorded.value = await work?.itemsOf(memo.value.turn)
}
</script>

<template>
  <div v-if="shown !== 'none' && (lines.length || memo)" class="tw:mt-3 tw:min-w-0">
    <button class="tw:flex tw:items-center tw:gap-5 tw:max-w-full tw:h-20 tw:py-0 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-wash/4 tw:text-muted tw:text-[11px] tw:whitespace-nowrap tw:hover:text-text" :title="open ? 'Свернуть ход работы' : 'Что ИИ сделал для ответа'" @click="toggle">
      <Icon :name="open ? 'chevronDown' : 'chevronRight'" :size="11" class="tw:flex-none" />
      <span v-if="memo?.thoughtMs !== undefined" class="tw:flex-none">{{ thoughtFor(memo.thoughtMs) }}</span>
      <span v-if="memo?.thoughtMs !== undefined && lines.length" class="tw:flex-none">·</span>
      <template v-if="lines.length">
        <span class="tw:flex-none">{{ sum.count }}</span>
        <span class="tw:min-w-0 tw:truncate tw:font-data">{{ sum.tools }}</span>
        <span v-if="sum.failed" class="tw:flex-none tw:text-down-fg">· ошибок: {{ sum.failed }}</span>
      </template>
    </button>
    <template v-if="open">
      <ChatWorkItems v-if="items.length" class="tw:mt-3" :items="items" />
      <p v-else class="tw:m-0 tw:mt-3 tw:px-6 tw:text-[11px] tw:text-muted">Записи этого хода на компьютере уже нет</p>
    </template>
  </div>
</template>
