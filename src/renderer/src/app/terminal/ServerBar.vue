<script setup lang="ts">
/**
 * How the server of the tab in front is doing, in one line: name, processor with its little graph, memory, disks,
 * network, uptime, user; the shares taken — in the colour of their load, the numbers — in a room of one width. Never wraps: the less needed go first when narrow, the disks — as many as fit. A click on a
 * figure — its details beside it (ServerBarTip), asked from the server only then. The figures are no <button>s: the
 * panel's head they are in is dragged by them too; the typing stays in the shell (mousedown.prevent).
 */
import { computed, shallowRef } from 'vue'
import { megabits, SERVER_METRICS, uptimeText, type ServerMetricId } from '@shared/ssh/serverMetrics'
import { loadLevel, type LoadLevel } from '@shared/ssh/serverStats'
import { usedOfText } from '@shared/sizeText'
import Icon from '../../components/Icon.vue'
import type { IconName } from '../../components/Icon.vue'
import { cpuHistory, type ShownServer } from '../../lib/serverStats'
import ServerBarTip from './ServerBarTip.vue'

const props = defineProps<{ server: ShownServer }>()
const stats = computed(() => props.server.stats)

/** The colour of a share taken (styles/colors/integrations.css). */
const LEVEL_COLOR = { low: 'tw:text-load-low', mid: 'tw:text-load-mid', high: 'tw:text-load-high', full: 'tw:text-load-full' } as const satisfies Record<LoadLevel, string>
const levelOf = (percent: number) => LEVEL_COLOR[loadLevel(percent)]

/** One value of a figure (the disks have several). */
interface Part {
  key: string
  text: string
  /** Its colour, when it is a share taken. */
  color?: string
}
interface Figure {
  id: ServerMetricId
  icon: IconName
  parts: Part[]
  /** Where it hides when the line is narrow. */
  hides?: string
}
/** A percent in the room of three digits: the line stays still when it grows. */
const percentText = (v?: number) => `${v === undefined ? '—' : Math.round(v)}%`.padStart(4)
/** A speed in the room of `99,9` and `1000`. */
const speedText = (v?: number) => (v === undefined ? '—' : megabits(v)).padStart(4)
/** The figures there are now, in their order. */
const figures = computed<Figure[]>(() => {
  const s = stats.value
  const one = (text: string, color?: string): Part[] => [{ key: '', text, color }]
  const list: Figure[] = [{ id: 'host', icon: 'server', parts: one(s?.host || props.server.address) }]
  if (!s) return list
  // (these two need two readings: their room is kept from the first)
  list.push({ id: 'cpu', icon: 'cpu', parts: one(percentText(s.cpu), s.cpu === undefined ? undefined : levelOf(s.cpu)) })
  if (s.memory) list.push({ id: 'memory', icon: 'memory', parts: one(usedOfText(s.memory.used, s.memory.total), levelOf((s.memory.used / s.memory.total) * 100)) })
  if (s.disks.length) list.push({ id: 'disks', icon: 'hardDrive', parts: s.disks.map((d) => ({ key: d.mount, text: `${d.mount}:${percentText(d.percent)}`, color: levelOf(d.percent) })) })
  list.push({ id: 'network', icon: 'globe', parts: one(`↑${speedText(s.net?.up)}  ↓${speedText(s.net?.down)} Мбит/с`), hides: 'tw:@max-[620px]/srv:hidden' })
  if (s.uptime !== undefined) list.push({ id: 'uptime', icon: 'clock', parts: one(uptimeText(s.uptime)), hides: 'tw:@max-[720px]/srv:hidden' })
  if (s.user) list.push({ id: 'user', icon: 'user', parts: one(s.user), hides: 'tw:@max-[820px]/srv:hidden' })
  return list
})
/** How a figure takes its room: the name gives way first, the disks — as many as fit, the others stay whole. */
const ROOM: Partial<Record<ServerMetricId, string>> = { host: 'tw:min-w-0 tw:text-info-fg', disks: 'tw:flex-[1_1_0] tw:min-w-70 tw:max-w-max' }
/** The graph's line in a box of 100 × 100 (the newest at the right). */
const graph = computed(() => {
  const h = cpuHistory.value
  const step = 100 / Math.max(1, h.length - 1)
  return h.map((v, i) => `${(i * step).toFixed(1)},${(100 - v).toFixed(1)}`).join(' ')
})

// ---------- the details: a click on a figure shows them, another one — hides ----------
const tip = shallowRef<{ metric: ServerMetricId; anchor: HTMLElement }>()
function toggle(metric: ServerMetricId, e: MouseEvent): void {
  tip.value = tip.value?.metric === metric ? undefined : { metric, anchor: e.currentTarget as HTMLElement }
}
const hint = (metric: ServerMetricId) => `${SERVER_METRICS[metric].label} · нажмите — подробности`

const FIGURE = 'tw:inline-flex tw:items-center tw:gap-4 tw:h-20 tw:px-6 tw:rounded-r2 tw:whitespace-nowrap tw:cursor-pointer tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-hover'
</script>

<template>
  <div class="tw:@container/srv tw:flex-1 tw:min-w-0 tw:h-20 tw:tracking-normal tw:tabular-nums" @mousedown.prevent>
    <div class="tw:flex tw:items-center tw:gap-2 tw:h-full tw:min-w-0">
      <span
        v-for="f in figures"
        :key="f.id"
        role="button"
        :title="hint(f.id)"
        :class="[FIGURE, { on: tip?.metric === f.id }, f.hides, ROOM[f.id] ?? 'tw:flex-none']"
        @click="toggle(f.id, $event)"
      >
        <Icon :name="f.icon" :size="12" />
        <!-- (one line: the values that do not fit go to the next one, which is cut off) -->
        <span class="tw:flex tw:flex-wrap tw:gap-x-8 tw:h-16 tw:leading-[16px] tw:min-w-0 tw:overflow-hidden">
          <span v-for="p in f.parts" :key="p.key" class="tw:max-w-full tw:truncate tw:whitespace-pre" :class="p.color">{{ p.text }}</span>
        </span>
        <svg v-if="f.id === 'cpu'" class="tw:flex-none tw:w-44 tw:h-12 tw:rounded-r1 tw:bg-wash/6 tw:@max-[500px]/srv:hidden" :class="f.parts[0].color" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline :points="graph" fill="none" stroke="currentColor" stroke-width="1.2" vector-effect="non-scaling-stroke" />
        </svg>
      </span>
    </div>
    <ServerBarTip v-if="tip" :server-id="server.id" :metric="tip.metric" :anchor="tip.anchor" @close="tip = undefined" />
  </div>
</template>
