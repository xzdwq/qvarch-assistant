<script setup lang="ts">
/**
 * The line over a chat's input: one's agent at work there — thinking, calling a tool, waiting for a yes — with its stop;
 * else who is typing.
 */
import { computed } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import { agentStatusText, type AgentWorking } from '@shared/agent/steer'

const props = defineProps<{ working?: AgentWorking; typing: string }>()
defineEmits<{ stop: [] }>()

const text = computed(() => (props.working ? agentStatusText(props.working) : props.typing))
</script>

<template>
  <div class="tw:flex tw:items-center tw:gap-6 tw:h-20 tw:my-4 tw:px-6 tw:text-muted tw:text-[11.5px] tw:whitespace-nowrap">
    <span class="tw:min-w-0 tw:truncate" :class="{ 'tw:text-warn': working?.waiting }">{{ text }}</span>
    <button v-if="working" class="tw:inline-flex tw:flex-none tw:items-center tw:gap-3 tw:h-20 tw:py-0 tw:px-8 tw:rounded-full tw:text-[11px]" title="Остановить ИИ" @click="$emit('stop')"><Icon name="stop" :size="9" />Стоп</button>
  </div>
</template>
