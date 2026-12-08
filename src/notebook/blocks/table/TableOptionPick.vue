<script setup lang="ts">
/**
 * A choice column's cell being typed in: the column's values under it (narrowed by what is typed) — a click takes
 * one; a new value is just typed. Over everything, kept by the cell.
 */
import { computed } from 'vue'
import Popover from '@renderer/components/Popover.vue'
import { optionTone } from './modelTypes'

const props = defineProps<{ anchor?: HTMLElement; options: string[]; typed: string }>()
const emit = defineEmits<{ pick: [v: string] }>()
const open = computed({ get: () => !!props.anchor && shown.value.length > 0, set: () => undefined })
const shown = computed(() => {
  const q = props.typed.trim().toLowerCase()
  const all = props.options.filter((o) => o.toLowerCase().includes(q))
  return all.length === 1 && all[0].toLowerCase() === q ? props.options : all
})
</script>

<template>
  <Popover v-model:open="open" :anchor="anchor" :width="200" :esc="false" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <button v-for="o in shown.slice(0, 40)" :key="o" type="button" class="tw:flex tw:items-center tw:gap-8 tw:h-28 tw:px-8 tw:rounded-r2 tw:text-left tw:hover:bg-hover" @mousedown.prevent @click="emit('pick', o)">
      <i class="tw:flex-none tw:w-8 tw:h-8 tw:rounded-full tw:[background:var(--c)]" :style="{ '--c': `var(--option-${optionTone(o, 8)})` }"></i><span class="tw:min-w-0 tw:truncate tw:text-text">{{ o }}</span>
    </button>
  </Popover>
</template>
