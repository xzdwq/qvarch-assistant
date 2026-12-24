<script setup lang="ts">
/** A message that did not go: why, and what to do with it — send it again or take it away. */
import Icon from '@renderer/components/Icon.vue'

defineProps<{ why: string }>()
defineEmits<{ retry: []; discard: [] }>()
</script>

<template>
  <span class="tw:flex tw:flex-none tw:items-center tw:gap-2 tw:text-[10.5px]">
    <span class="tw:max-w-160 tw:truncate tw:text-down-fg" :title="why">{{ why }}</span>
    <button class="tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:text-text" title="Повторить" @click="$emit('retry')"><Icon name="refresh" :size="12" /></button>
    <button class="tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-20 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:text-text" title="Убрать" @click="$emit('discard')"><Icon name="x" :size="12" /></button>
  </span>
</template>
