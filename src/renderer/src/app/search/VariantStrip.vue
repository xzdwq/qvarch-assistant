<script setup lang="ts">
/**
 * A row's variants, picked right in it. More of them than there is room for: the one moved to (else the one set) is always
 * in sight, the edges say there are more — pressed, they show them.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { SearchChoice } from '@shared/search/rows'
import Icon from '../../components/Icon.vue'

const props = defineProps<{
  choices: readonly SearchChoice[]
  /** The one moved to (none — the row is not the one picked). */
  at?: number
  /** Signs only (the emoji). */
  bare?: boolean
}>()
const emit = defineEmits<{ pick: [variant: number] }>()

const strip = ref<HTMLElement>()
const more = ref({ left: false, right: false })
/** The room kept beside the one shown: a neighbour is seen, not covered by the edge. */
const BESIDE = 28
const PAGE = 0.7

function look(): void {
  const el = strip.value
  if (el) more.value = { left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }
}
function show(i: number): void {
  const el = strip.value
  const b = el?.querySelectorAll<HTMLElement>('button')[i]
  if (!el || !b) return
  const left = b.offsetLeft - BESIDE
  const right = b.offsetLeft + b.offsetWidth + BESIDE
  if (left < el.scrollLeft) el.scrollLeft = left
  else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth
  look()
}
const shown = (): number => props.at ?? props.choices.findIndex((c) => c.on)
watch([() => props.at, () => props.choices], () => show(shown()), { flush: 'post' })
const ro = new ResizeObserver(() => show(shown()))
onMounted(() => strip.value && ro.observe(strip.value))
onBeforeUnmount(() => ro.disconnect())
const page = (by: 1 | -1): void => strip.value?.scrollBy({ left: by * strip.value.clientWidth * PAGE, behavior: 'smooth' })

const EDGES = [
  { side: 'left', by: -1, icon: 'chevronLeft', title: 'Предыдущие варианты', place: 'tw:left-0' },
  { side: 'right', by: 1, icon: 'chevronRight', title: 'Ещё варианты', place: 'tw:right-0' },
] as const
</script>

<template>
  <span class="tw:relative tw:flex-1 tw:min-w-0 tw:flex tw:items-center">
    <span ref="strip" class="tw:relative tw:flex-1 tw:min-w-0 tw:flex tw:items-center tw:gap-4 tw:overflow-x-auto tw:overflow-y-hidden tw:[scrollbar-width:none]" :class="{ 'tw:justify-between': bare }" @scroll.passive="look">
      <button
        v-for="(c, i) in choices"
        :key="c.key"
        type="button"
        tabindex="-1"
        class="tw:flex-none tw:inline-flex tw:items-center tw:gap-4 tw:h-22 tw:py-0 tw:px-8 tw:cursor-pointer tw:border tw:border-border-2 tw:rounded-r2 tw:bg-transparent tw:text-[11.5px] tw:text-text-2 tw:hover:enabled:border-accent tw:[&.on]:text-accent-fg tw:[&.at]:border-accent tw:[&.at]:bg-accent-soft tw:[&.at]:text-text-hi"
        :class="{ on: c.on, at: i === at, 'tw:[&&]:border-transparent tw:[&&]:px-4 tw:[&&]:text-[16px] tw:[&&.at]:border-accent': bare }"
        :title="c.hint ?? c.title"
        @click.stop="emit('pick', i)"
      >
        <i v-if="c.cssVar" class="tw:w-12 tw:h-12 tw:rounded-[3px]" :style="{ background: `var(${c.cssVar})` }"></i>
        <template v-else>{{ c.title }}</template>
        <Icon v-if="c.on" name="check" :size="11" />
      </button>
    </span>
    <template v-for="e in EDGES" :key="e.side">
      <button v-if="more[e.side]" type="button" tabindex="-1" class="tw:absolute tw:top-0 tw:flex tw:items-center tw:justify-center tw:w-20 tw:h-22 tw:p-0 tw:cursor-pointer tw:border-0 tw:rounded-none tw:bg-pop tw:text-muted tw:hover:enabled:text-text" :class="e.place" :title="e.title" @click.stop="page(e.by)"><Icon :name="e.icon" :size="12" /></button>
    </template>
  </span>
</template>
