<script setup lang="ts">
/** What is being dragged, named by the pointer (over everything, taking no presses). */
import Icon from './Icon.vue'

defineProps<{ x: number; y: number; label: string; icon?: string }>()
</script>

<template>
  <Teleport to="body">
    <div class="tw:fixed tw:left-0 tw:top-0 tw:z-5000 tw:flex tw:items-center tw:gap-6 tw:max-w-260 tw:h-26 tw:px-10 tw:border tw:border-accent-line tw:rounded-r2 tw:bg-pop tw:text-text tw:text-[12px] tw:whitespace-nowrap tw:shadow-pop tw:pointer-events-none" :style="{ transform: `translate(${x + 12}px, ${y + 10}px)` }">
      <Icon v-if="icon" :name="icon" :size="12" class="tw:flex-none" /><span class="tw:min-w-0 tw:truncate">{{ label }}</span>
    </div>
  </Teleport>
</template>
