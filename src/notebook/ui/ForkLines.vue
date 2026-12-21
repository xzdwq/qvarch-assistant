<script setup lang="ts">
/**
 * A chat row's lines of the forks' tree (drawn over its left padding): the lines of the levels above going on, its own
 * elbow from the chat it was forked from, the line down to its own forks. Geometry — `FORK_LEVEL` a level, the icon
 * tile `FORK_TILE` wide at the row's padding.
 */
import { computed } from 'vue'
import { FORK_LEVEL, FORK_PAD, FORK_TILE } from './forkLines'

const props = defineProps<{ depth: number; last: boolean; rails: readonly boolean[]; kids: boolean }>()
/** The middle of the tile one level above `level` (where that level's line runs). */
const x = (level: number) => FORK_PAD + (level - 1) * FORK_LEVEL + FORK_TILE / 2
const rails = computed(() => props.rails.map((on, i) => (on ? x(i + 1) : -1)).filter((v) => v >= 0))
const line = 'tw:absolute tw:w-1 tw:bg-border-3 tw:pointer-events-none'
</script>

<template>
  <span v-for="left in rails" :key="left" :class="line" class="tw:top-0 tw:bottom-0" :style="{ left: `${left}px` }"></span>
  <template v-if="depth > 0">
    <span :class="line" class="tw:top-0" :style="{ left: `${x(depth)}px`, bottom: last ? '50%' : '0' }"></span>
    <span class="tw:absolute tw:h-1 tw:top-1/2 tw:bg-border-3 tw:pointer-events-none" :style="{ left: `${x(depth)}px`, width: `${FORK_LEVEL - FORK_TILE / 2}px` }"></span>
  </template>
  <span v-if="kids" :class="line" class="tw:bottom-0" :style="{ left: `${x(depth + 1)}px`, top: `calc(50% + ${FORK_TILE / 2}px)` }"></span>
</template>
