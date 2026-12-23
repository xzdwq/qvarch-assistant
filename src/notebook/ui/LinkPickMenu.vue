<script setup lang="ts">
/**
 * The picker's list: a head per group (its icon and title), its things under it; the current one marked (kept in
 * sight as ↑ ↓ move it). A press takes one and leaves the focus in the field (`mousedown` does not take it).
 */
import { nextTick, ref, watch } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import type { PickGroup } from './useLinkPicks'

const props = defineProps<{ groups: PickGroup[]; current: number }>()
const emit = defineEmits<{ pick: [item: string] }>()

/** The place of a group's first thing in the whole list (what `current` counts in). */
const startOf = (gi: number) => props.groups.slice(0, gi).reduce((n, g) => n + g.picks.length, 0)
const list = ref<HTMLElement>()
watch(
  () => props.current,
  async () => {
    await nextTick()
    list.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' })
  },
)
</script>

<template>
  <div ref="list" class="tw:flex tw:flex-col tw:min-h-0 tw:overflow-auto">
    <template v-for="(g, gi) in groups" :key="g.key">
      <div class="tw:flex tw:items-center tw:gap-6 tw:h-24 tw:px-8 tw:text-muted tw:text-[11px] tw:whitespace-nowrap"><Icon :name="g.icon" :size="11" />{{ g.title }}</div>
      <button
        v-for="(p, i) in g.picks"
        :key="p.item"
        type="button"
        class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-26 tw:px-8 tw:pl-24 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:hover:bg-hover tw:[&.on]:bg-accent/18"
        :class="{ on: startOf(gi) + i === current }"
        :title="p.item"
        @mousedown.prevent
        @click="emit('pick', p.item)"
      >
        <span class="tw:min-w-0 tw:truncate">{{ p.label }}</span>
        <span v-if="p.detail" class="tw:flex-none tw:max-w-[45%] tw:ml-auto tw:truncate tw:text-muted tw:text-[11px]">{{ p.detail }}</span>
      </button>
    </template>
  </div>
</template>
