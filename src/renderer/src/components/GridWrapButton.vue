<script setup lang="ts">
import Icon from './Icon.vue'

/** A table of values: its cells' text wrapped, or in one line each cut with «…». */
const wrap = defineModel<boolean>({ required: true })
</script>

<template>
  <button type="button" class="tw:inline-grid tw:flex-none tw:place-items-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:[&.on]:not-hover:bg-accent/20 tw:[&.on]:not-hover:text-accent-fg tw:hover:bg-hover tw:hover:text-text" :class="{ on: wrap }" :title="wrap ? 'Текст в ячейках переносится — нажмите: в одну строку с «…»' : 'Текст в ячейках в одну строку, длинный — с «…» (клик по ячейке — целиком). Нажмите — переносить'" @mousedown.prevent @click="wrap = !wrap"><Icon name="rows" :size="13" /></button>
</template>
