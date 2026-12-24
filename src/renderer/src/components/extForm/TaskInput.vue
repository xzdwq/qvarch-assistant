<script setup lang="ts">
import { computed } from 'vue'
import type { TaskRef } from '@shared/jira'
import TaskPicker from '../TaskPicker.vue'

/** One task: its key by the picker, its title beside. */
const value = defineModel<TaskRef | null>({ required: true })
const list = computed({ get: () => (value.value ? [value.value] : []), set: (l) => (value.value = l[0] ?? null) })
</script>

<template>
  <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
    <TaskPicker v-model="list" single square />
    <span class="tw:min-w-0 tw:truncate tw:text-text-2 tw:text-[12.5px]" :title="value?.summary">{{ value ? value.summary : 'не выбрана' }}</span>
  </div>
</template>
