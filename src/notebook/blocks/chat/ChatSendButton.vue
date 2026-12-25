<script setup lang="ts">
/**
 * The round button at the end of a chat's input: sends what is typed, or records a voice when nothing is. While an agent
 * works in the chat it is a thinking orb doing the same (a message sent then reaches the agent at its next step); under
 * the pointer the orb gives way to the button's own icon.
 */
import { computed } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import ThinkingOrb from '@renderer/components/ThinkingOrb.vue'
import { cssHex } from '@renderer/lib/cssColor'
import { agentStatusText, type AgentWorking } from '@shared/agent/steer'
import { WORK_ORBS } from '@shared/agent/workOrb'
import { useWorkOrb } from './useWorkOrb'

const ACTS = {
  send: { icon: 'send', size: 15, title: 'Отправить', look: 'tw:bg-accent tw:text-on-accent-btn tw:hover:enabled:brightness-110 tw:disabled:opacity-50' },
  voice: { icon: 'mic', size: 16, title: 'Записать голосовое', look: 'tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text' },
} as const
const props = defineProps<{ act: keyof typeof ACTS; working?: AgentWorking; sending: boolean; disabled: boolean }>()
defineEmits<{ press: [] }>()

const orb = useWorkOrb(() => props.working)
const look = computed(() => orb.value && WORK_ORBS[orb.value.phase])
const title = computed(() => [props.sending ? 'Отправляется…' : ACTS[props.act].title, props.working && agentStatusText(props.working)].filter(Boolean).join(' · '))
</script>

<template>
  <button
    class="tw:group/send tw:relative tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-36 tw:h-36 tw:p-0 tw:border-0 tw:rounded-full"
    :class="orb ? 'tw:bg-wash/8 tw:text-text tw:hover:enabled:bg-wash/14 tw:disabled:opacity-100' : ACTS[act].look"
    :title="title"
    :aria-label="title"
    :disabled="disabled"
    @click="$emit('press')"
  >
    <Transition name="fade">
      <ThinkingOrb v-if="orb && look" :key="orb.state" :state="orb.state" :size="32" :speed="look.speed" :tint="cssHex(look.tint)" aria-hidden="true" class="tw:absolute tw:top-2 tw:left-2 tw:pointer-events-none tw:group-hover/send:group-enabled/send:opacity-15 tw:group-focus-visible/send:group-enabled/send:opacity-15" />
    </Transition>
    <Icon :name="ACTS[act].icon" :size="ACTS[act].size" :class="{ 'tw:opacity-0 tw:group-hover/send:group-enabled/send:opacity-100 tw:group-focus-visible/send:group-enabled/send:opacity-100': orb }" />
  </button>
</template>
