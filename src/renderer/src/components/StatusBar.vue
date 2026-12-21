<script setup lang="ts">
const version = __APP_VERSION__
import { computed } from 'vue'
import { agoShort, memoryShort } from '@shared/browser/tabStats'
import { clockText } from '@shared/timeText'
import { useDay } from '../lib/useDay'
import { todayKey } from '../lib/today'
import { termLight, useTermSessions } from '../lib/terminal'
import { dockOn, toggleDock } from '../lib/termDock'
import { recItems, recState, startBrowser } from '../lib/browser'
import { useTransport } from '../lib/transport'
import { aiWaiting, aiWorking } from '../lib/aiSignals'
import { noteTitle, openNote } from '../lib/mentions'
import { useTabStats } from '../lib/useTabStats'
import { aiPulseNow } from '../lib/agent/aiPulse'
import { agentPanelIfAny } from '../app/agent/agentPanelContext'
import Icon from './Icon.vue'

/**
 * The window's bottom line (a terminal's status bar): the call, the terminal (always: its light, a click — its bottom
 * panel), the AI at work / waiting; while the Браузер is open — its shown tab at a glance (memory, requests, the last
 * XHR / WebSocket); the clock. The connections (Jira, Outlook) — in the settings.
 */
defineProps<{ section: string }>()
const emit = defineEmits<{ browser: [] }>()
startBrowser()
const terms = useTermSessions()
/** The server's version, by the app's (the last known; none — never connected). */
const transport = useTransport()
const { live, now } = useDay(todayKey)
const { stats: tab, now: tabNow } = useTabStats()
const clock = computed(() => clockText(now.value, { seconds: true }))
const panel = agentPanelIfAny()
/** The AI's light: every chat's (the panel there), else the notes' (a harness run in a note). */
const pulse = computed(() => {
  if (panel && aiPulseNow.value) return aiPulseNow.value
  const note = aiWaiting.value[0] ?? aiWorking.value[0]
  if (!note) return undefined
  const waiting = !!aiWaiting.value.length
  const notes = waiting ? aiWaiting.value : aiWorking.value
  return { state: waiting ? 'waiting' : 'working', text: `${waiting ? 'ИИ ЖДЁТ' : 'ИИ РАБОТАЕТ'}${notes.length > 1 ? ` · ${notes.length}` : ''}`, hint: `${waiting ? 'ИИ ждёт вас' : 'ИИ работает'}: ${notes.map(noteTitle).join(', ')} — открыть`, note } as const
})
function openPulse(): void {
  const p = pulse.value
  if (!p) return
  if ('room' in p) panel?.show(p.room)
  else openNote(p.note)
}
const date = computed(() => new Date(now.value).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }))
</script>

<template>
  <footer class="sb tw:flex-none tw:flex tw:items-center tw:gap-12 tw:h-24 tw:py-0 tw:px-10 tw:border-t tw:border-t-border tw:bg-panel tw:text-muted tw:font-data tw:text-[10.5px] tw:tracking-[0.05em] tw:whitespace-nowrap tw:overflow-hidden tw:select-none tw:@container">
    <span class="it tw:group/it tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:[&.live]:not-[&.call]:text-up-fg tw:[&.call]:text-down-fg" :class="live.inCall ? 'call' : 'live'" :title="live.inCall ? 'Идёт созвон — он попадёт в день сам' : 'Qvarch работает'">
      <i class="led tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-dim tw:group-[.live]/it:not-group-[.call]/it:bg-up tw:group-[.live]/it:not-group-[.call]/it:[box-shadow:0_0_6px_color-mix(in_srgb,var(--up)_60%,transparent)] tw:group-[.call]/it:bg-down tw:group-[.call]/it:[box-shadow:0_0_6px_color-mix(in_srgb,var(--down)_70%,transparent)] tw:group-[.call]/it:animate-[Shared-blink-35_1s_steps(2)_infinite]"></i>{{ live.inCall ? `CALL${live.callApp ? ` · ${live.callApp}` : ''}` : 'LIVE' }}
    </span>
    <span class="sep tw:flex-none tw:w-1 tw:h-12 tw:bg-border-2"></span>
    <button class="it term tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:h-18 tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:text-inherit tw:[font:inherit] tw:tracking-[inherit] tw:cursor-default tw:hover:not-[&.err]:text-text tw:[&.err]:text-down-fg tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3 tw:[&.open]:bg-accent/16 tw:[&.open]:not-[&.err]:text-text" :class="[termLight.kind, { open: dockOn }]" :title="`${terms.length ? termLight.title : 'Терминал'} · ${dockOn ? 'скрыть панель' : 'открыть панель внизу'} (Ctrl+\`)`" @click="toggleDock">
      <i class="led tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-dim tw:[&.on]:not-[&.busy]:not-[&.err]:bg-up tw:[&.on]:[box-shadow:0_0_6px_color-mix(in_srgb,var(--up)_60%,transparent)] tw:[&.busy]:not-[&.err]:bg-warn tw:[&.busy]:animate-[Shared-blink-35_1s_steps(2)_infinite] tw:[&.err]:bg-down" :class="termLight.kind" :style="termLight.color ? { background: termLight.color, boxShadow: `0 0 8px ${termLight.color}` } : undefined"></i>TERMINAL<template v-if="termLight.label"> · {{ termLight.label }}</template>
    </button>
    <button v-if="recState.on" class="it term rec tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:h-18 tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:[font:inherit] tw:tracking-[inherit] tw:cursor-default tw:text-down-fg tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" title="Браузер записывает запросы — открыть" @click="emit('browser')"><i class="led err blinkrec tw:animate-[Shared-blink-35_1s_steps(2)_infinite] tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-down"></i>REC · {{ recItems.length }}</button>
    <button
      v-if="pulse"
      class="it ai tw:inline-flex tw:items-center tw:gap-6 tw:min-w-0 tw:max-w-[360px] tw:h-18 tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:[font:inherit] tw:tracking-[inherit] tw:cursor-default tw:hover:bg-hover"
      :class="pulse.state === 'waiting' ? 'tw:text-warn-fg' : 'tw:text-up-fg'"
      :title="pulse.hint"
      @click="openPulse"
    >
      <Icon v-if="pulse.state === 'waiting'" name="users" :size="11" class="tw:flex-none tw:animate-[Shared-blink-35_1s_steps(2)_infinite]" />
      <i v-else class="led tw:flex-none tw:w-6 tw:h-6 tw:rounded-[50%] tw:bg-up tw:animate-pulse tw:[box-shadow:0_0_6px_color-mix(in_srgb,var(--up)_60%,transparent)]"></i>
      <span class="tw:truncate">{{ pulse.text }}</span>
    </button>
    <template v-if="tab">
      <span class="sep tw:flex-none tw:w-1 tw:h-12 tw:bg-border-2"></span>
      <span class="it n tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums" title="Память процесса страницы активной вкладки">ПАМЯТЬ <b class="tw:text-text tw:font-semibold">{{ memoryShort(tab.memoryKb) }}</b></span>
      <span class="it n tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums" title="Запросов с открытия страницы">ЗАПРОСЫ <b class="tw:text-text tw:font-semibold">{{ tab.requests }}</b></span>
      <span class="it n tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums tw:[&&]:@max-[760px]:hidden" title="Сколько прошло с последнего XHR / fetch">HTTP <b class="tw:text-text tw:font-semibold">{{ agoShort(tab.lastHttp, tabNow) }}</b></span>
      <span class="it n tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums tw:[&&]:@max-[760px]:hidden" title="Сколько прошло с последнего подключения WebSocket (сообщения внутри соединения не видны)">WS <b class="tw:text-text tw:font-semibold">{{ agoShort(tab.lastWs, tabNow) }}</b></span>
    </template>
    <span class="grow tw:flex-1"></span>
    <span class="it sec tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:text-accent-fg tw:uppercase">{{ section }}</span>
    <span class="sep tw:flex-none tw:w-1 tw:h-12 tw:bg-border-2"></span>
    <span class="it n opt tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums tw:[&&]:@max-[760px]:hidden">{{ date }}</span>
    <span class="it n clk tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums tw:text-text">{{ clock }}</span>
    <span class="sep tw:flex-none tw:w-1 tw:h-12 tw:bg-border-2"></span>
    <span v-if="transport.server" class="it n opt tw:text-muted tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums tw:[&&]:@max-[760px]:hidden" :title="`Сервер ${transport.server}${transport.status === 'online' ? '' : ' (последняя известная версия — сейчас не подключено)'}`">SRV v{{ transport.server }}</span>
    <span class="it n ver tw:text-muted tw:inline-flex tw:items-center tw:gap-6 tw:flex-none tw:tabular-nums" :title="`Qvarch Assistant ${version}`">v{{ version }}</span>
  </footer>
</template>

<style scoped src="./StatusBar.css"></style>
