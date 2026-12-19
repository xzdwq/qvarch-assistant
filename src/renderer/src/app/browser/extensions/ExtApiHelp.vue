<script setup lang="ts">
/**
 * What an extension's scripts may use — the page script's `qa` and the background's `ext` — at hand in its editor
 * (folded until asked for).
 */
import { EXT_API_BACKGROUND, EXT_API_PAGE } from '@shared/extensions/apiHelp'

defineProps<{ part: 'page' | 'background' }>()
</script>

<template>
  <details class="tw:text-[11.5px] tw:text-muted">
    <summary class="tw:cursor-pointer tw:select-none tw:hover:text-text">Справка: {{ part === 'page' ? 'qa в скрипте страницы' : 'ext в фоне' }}</summary>
    <pre class="tw:mt-4 tw:mb-0 tw:p-8 tw:border tw:border-border tw:rounded-[6px] tw:bg-bg tw:text-text-2 tw:font-data tw:text-[11px] tw:leading-[1.45] tw:overflow-auto tw:whitespace-pre">{{ part === 'page' ? EXT_API_PAGE : EXT_API_BACKGROUND }}</pre>
  </details>
</template>
