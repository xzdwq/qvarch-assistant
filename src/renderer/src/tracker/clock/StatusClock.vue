<script setup lang="ts">
import { computed, ref } from 'vue'
import { clockText } from '@shared/timeText'
import Popover from '../../components/Popover.vue'
import ClockCalendar from './ClockCalendar.vue'

/** The status line's date and time; a click — the calendar over it (a second one closes it). */
const props = defineProps<{ now: number; workDays?: number[] }>()
const open = ref(false)
const btn = ref<HTMLElement>()
const date = computed(() => new Date(props.now).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }))
const clock = computed(() => clockText(props.now, { seconds: true }))
</script>

<template>
  <button
    ref="btn"
    class="it n clk tw:inline-flex tw:items-center tw:gap-12 tw:flex-none tw:h-18 tw:py-0 tw:px-4 tw:border-0 tw:bg-transparent tw:text-inherit tw:[font:inherit] tw:tracking-[inherit] tw:tabular-nums tw:cursor-default tw:hover:bg-hover tw:[&.open]:bg-accent/16"
    :class="{ open }"
    title="Календарь"
    @click="open = !open"
  >
    <span class="tw:[&&]:@max-[760px]:hidden">{{ date }}</span>
    <span class="tw:text-text">{{ clock }}</span>
  </button>
  <Popover v-model:open="open" :anchor="btn" :width="308" max-height="none" class="cc-pop tw:p-10 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:text-text tw:shadow-pop">
    <ClockCalendar :work-days="workDays" @close="open = false" />
  </Popover>
</template>
