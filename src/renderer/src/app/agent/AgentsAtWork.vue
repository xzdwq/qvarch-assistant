<script setup lang="ts">
/**
 * The agents at work right now, in every chat (the panel's top): a line each — the chat, the agent, what it does now
 * (a tool, thinking, waiting for a yes), since when; a click opens the chat, ■ stops its work. Several chats at once
 * are seen side by side; nothing at work — nothing shown.
 */
import { computed } from 'vue'
import { turnStatusText } from '@shared/agent/steer'
import { clockText } from '@shared/timeText'
import Icon from '@renderer/components/Icon.vue'
import { roomOf } from '@renderer/lib/chat'
import { agentSteps, agentWork, stopAgentIn } from '@renderer/lib/agentTurns'
import { placeOf } from '@renderer/lib/agent/places'
import { placeName } from '@shared/agent/places'
import { useAgentPanel } from './agentPanelContext'

/** Lines shown at most (the rest — counted). */
const SHOWN = 4
const p = useAgentPanel()
const rows = computed(() =>
  [...agentWork.value.values()]
    .map((w) => {
      const step = agentSteps.value.get(w.turn)
      const place = placeOf(w.room)
      return { ...w, title: roomOf(w.room)?.title ?? 'чат', project: place ? placeName(place) : '', status: turnStatusText(step), waiting: !!step?.waiting }
    })
    .sort((a, b) => Number(b.waiting) - Number(a.waiting) || (a.since ?? 0) - (b.since ?? 0)),
)
</script>

<template>
  <div v-if="rows.length" class="tw:flex-none tw:flex tw:flex-col tw:gap-1 tw:mx-8 tw:mb-6 tw:p-4 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-white/3">
    <div class="tw:flex tw:items-center tw:gap-6 tw:px-4 tw:text-muted tw:text-[10.5px] tw:font-semibold tw:uppercase tw:tracking-[0.06em]">
      <span class="tw:w-6 tw:h-6 tw:rounded-full tw:bg-accent tw:animate-pulse"></span>Работают сейчас · {{ rows.length }}
    </div>
    <div
      v-for="w in rows.slice(0, SHOWN)"
      :key="w.turn"
      class="tw:group tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-24 tw:px-4 tw:rounded-r2 tw:cursor-pointer tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:[&.on]:bg-accent/14"
      :class="{ on: p.room.value === w.room }"
      :title="`${w.title} · ${w.name}${w.project ? ` · папка ${w.project}` : ''} — открыть`"
      @click="p.show(w.room)"
    >
      <Icon v-if="w.waiting" name="alertTriangle" :size="11" class="tw:flex-none tw:text-warn-fg" />
      <b class="tw:flex-none tw:max-w-[40%] tw:truncate tw:font-medium tw:text-text">{{ w.title }}</b>
      <span class="tw:min-w-0 tw:truncate tw:text-muted">{{ w.name }} {{ w.status }}</span>
      <span class="tw:flex-1"></span>
      <span v-if="w.since" class="tw:flex-none tw:text-dim tw:text-[10.5px] tw:tabular-nums tw:group-hover:hidden">с {{ clockText(w.since) }}</span>
      <button class="tw:hidden tw:group-hover:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-down-fg" title="Остановить работу в этом чате" @click.stop="stopAgentIn(w.room)"><Icon name="stop" :size="10" /></button>
    </div>
    <span v-if="rows.length > SHOWN" class="tw:px-4 tw:text-muted tw:text-[11px]">и ещё {{ rows.length - SHOWN }}</span>
  </div>
</template>
