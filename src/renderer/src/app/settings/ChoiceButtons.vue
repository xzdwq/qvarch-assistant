<script setup lang="ts" generic="T extends string">
/** One of a few, as buttons in a row (`undefined` — a choice of its own: «as for all»). */
defineProps<{ options: ReadonlyArray<{ id: T | undefined; title: string }>; disabled?: boolean }>()
const model = defineModel<T | undefined>({ required: true })
</script>

<template>
  <div class="tw:inline-flex tw:self-start tw:max-w-full tw:overflow-x-auto tw:border tw:border-border-2 tw:rounded-r2" role="group">
    <button
      v-for="o in options"
      :key="o.id ?? ''"
      type="button"
      class="tw:flex-none tw:h-26 tw:py-0 tw:px-10 tw:border-0 tw:rounded-none tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-text"
      :class="{ on: model === o.id }"
      :disabled="disabled"
      :aria-pressed="model === o.id"
      @click="model = o.id"
    >
      {{ o.title }}
    </button>
  </div>
</template>
