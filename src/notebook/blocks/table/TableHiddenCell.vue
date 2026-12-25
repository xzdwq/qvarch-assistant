<script setup lang="ts">
/** A hidden column's cell: dots in place of its text (their number tells nothing of its length), its value copied by the button. */
import { HIDDEN_ON_SCREEN } from '@shared/notebook/hiddenFields'
import Icon from '@renderer/components/Icon.vue'
import { useFlash } from '@renderer/lib/useFlash'

const props = defineProps<{ text: string }>()
const { shown: copied, flash } = useFlash(1200)
async function copy(): Promise<void> {
  await navigator.clipboard.writeText(props.text)
  flash(true)
}
</script>

<template>
  <span v-if="text.trim()" class="tw:flex tw:items-center tw:gap-6 tw:-mr-20">
    <span class="tw:flex-1 tw:min-w-0 tw:text-muted tw:select-none" title="Столбец скрыт: на экране и от ИИ">{{ HIDDEN_ON_SCREEN }}</span>
    <button type="button" class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-20 tw:h-18 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.ok]:text-up-fg" :class="{ ok: copied }" :title="copied ? 'Скопировано' : 'Скопировать значение'" @pointerdown.stop @mousedown.prevent @click.stop="copy"><Icon :name="copied ? 'check' : 'copy'" :size="12" /></button>
  </span>
  <template v-else>&nbsp;</template>
</template>
