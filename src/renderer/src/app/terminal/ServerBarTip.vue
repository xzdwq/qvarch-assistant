<script setup lang="ts">
/** A server figure's details beside it: asked from the server when shown (loading and a failure said in place). */
import { computed, shallowRef, watch } from 'vue'
import { SERVER_METRICS, type MetricDetail, type ServerMetricId } from '@shared/ssh/serverMetrics'
import Popover from '../../components/Popover.vue'
import { serverDetail } from '../../lib/serverStats'

const props = defineProps<{ serverId: string; metric: ServerMetricId; anchor: HTMLElement }>()
const emit = defineEmits<{ close: [] }>()
const open = computed({ get: () => true, set: (on) => on || emit('close') })

const detail = shallowRef<MetricDetail>()
const error = shallowRef('')
watch(
  () => [props.serverId, props.metric] as const,
  async ([id, metric], _was, onCleanup) => {
    // (another figure pointed at meanwhile: this answer is not for it)
    let live = true
    onCleanup(() => (live = false))
    detail.value = undefined
    error.value = ''
    try {
      const d = await serverDetail(id, metric)
      if (live) detail.value = d
    } catch (e) {
      if (live) error.value = e instanceof Error ? e.message : String(e)
    }
  },
  { immediate: true },
)
const empty = computed(() => detail.value && !detail.value.rows.length && !detail.value.table)
</script>

<template>
  <Popover v-model:open="open" :anchor="anchor" :width="400" align-left :chrome="16" class="tw:flex tw:flex-col tw:gap-6 tw:p-10 tw:overflow-y-auto tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12px] tw:text-text">
    <b class="tw:text-text-hi tw:font-semibold">{{ SERVER_METRICS[metric].label }}</b>
    <span v-if="error" class="tw:text-down-fg">{{ error }}</span>
    <span v-else-if="!detail" class="tw:text-muted">Спрашиваю сервер…</span>
    <span v-else-if="empty" class="tw:text-muted">Сервер ничего не сообщил</span>
    <template v-else>
      <dl v-if="detail.rows.length" class="tw:grid tw:grid-cols-[max-content_minmax(0,1fr)] tw:gap-x-12 tw:gap-y-3 tw:m-0">
        <template v-for="r in detail.rows" :key="r.label">
          <dt class="tw:text-muted">{{ r.label }}</dt>
          <dd class="tw:m-0 tw:[overflow-wrap:anywhere] tw:select-text">{{ r.value }}</dd>
        </template>
      </dl>
      <table v-if="detail.table" class="tw:w-full tw:border-collapse tw:font-data tw:text-[11.5px] tw:tabular-nums">
        <thead>
          <tr class="tw:text-muted">
            <th v-for="(h, i) in detail.table.head" :key="h" class="tw:py-2 tw:px-4 tw:font-normal tw:whitespace-nowrap" :class="i ? 'tw:text-right' : 'tw:text-left'">{{ h }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, n) in detail.table.rows" :key="n" class="tw:border-t tw:border-t-border">
            <td v-for="(cell, i) in row" :key="i" class="tw:py-2 tw:px-4 tw:max-w-140 tw:truncate tw:select-text" :class="i ? 'tw:text-right' : 'tw:text-left'" :title="cell.length > 16 ? cell : undefined">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </Popover>
</template>
