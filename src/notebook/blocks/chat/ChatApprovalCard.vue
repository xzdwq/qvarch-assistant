<script setup lang="ts">
/**
 * An agent's risky steps waiting for the person's yes, in their chat: what it wants to do, allowed this once / to the
 * end of its turn / refused. Only the agent's owner sees them (their window asks).
 */
import { computed } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import { answerApproval, approvalsIn } from '@renderer/lib/agent/approvals'

const props = defineProps<{ room: string }>()
const cards = computed(() => approvalsIn(props.room))
const btn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:gap-5 tw:h-24 tw:px-10 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover'
</script>

<template>
  <div v-for="c in cards" :key="c.id" class="tw:flex tw:flex-col tw:gap-6 tw:mx-6 tw:my-4 tw:py-8 tw:px-10 tw:border tw:border-warn/50 tw:rounded-r3 tw:bg-warn/10">
    <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:text-[12.5px]">
      <Icon name="alertTriangle" :size="13" class="tw:flex-none tw:text-warn-fg" />
      <b class="tw:flex-none tw:font-semibold">{{ c.agentName }} хочет:</b>
    </span>
    <code class="tw:block tw:min-w-0 tw:break-all tw:text-[12px] tw:text-text-2">{{ c.summary }}</code>
    <span class="tw:flex tw:items-center tw:gap-6 tw:flex-wrap">
      <button :class="btn" class="tw:border-accent tw:text-accent-fg" @click="answerApproval(c.id, 'allow')"><Icon name="check" :size="12" />Разрешить</button>
      <button :class="btn" title="Этот и все следующие рискованные шаги этого ответа ИИ — без вопроса (не запоминается; всегда без вопроса — «Авторазрешение» в настройках чата)" @click="answerApproval(c.id, 'allow-turn')"><Icon name="checkCheck" :size="12" />Разрешить всё</button>
      <button :class="btn" class="tw:hover:text-down-fg" @click="answerApproval(c.id, 'deny')"><Icon name="x" :size="12" />Отклонить</button>
    </span>
  </div>
</template>
