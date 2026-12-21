<script setup lang="ts">
/**
 * One property's value in the properties' panel, edited as its type asks: yes/no — a box; a text — a field with the
 * values the other notes have; a date — typed or picked in the calendar; a number, a list (comma separated) — a
 * field; a list of links (the chats a note is given to) — the links, each taken away by its cross. Written on Enter or
 * leaving the field; Esc — back to what it was.
 */
import { ref, watch } from 'vue'
import { isLinkList, propFromText, propLinkOf, propText, type PropType, type PropValue } from '@shared/notebook/noteProps'
import Icon from '@renderer/components/Icon.vue'
import { openUrl } from '@renderer/lib/links'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import DateField from '@renderer/components/DateField.vue'
import { propValues } from '../workspace/notePropsIndex'

const props = defineProps<{ name: string; type: PropType; value: PropValue }>()
const emit = defineEmits<{ set: [v: PropValue] }>()

/** How each type is edited. */
const EDITORS: Record<PropType, { by: 'check' | 'suggest' | 'date' | 'field'; hint?: string }> = {
  text: { by: 'suggest' },
  number: { by: 'field', hint: 'число' },
  check: { by: 'check' },
  date: { by: 'date' },
  list: { by: 'field', hint: 'через запятую' },
}
const draft = ref(propText(props.value))
watch(
  () => props.value,
  (v) => (draft.value = propText(v)),
)
function commit(s = draft.value): void {
  const v = propFromText(props.type, s)
  if (propText(v) !== propText(props.value) || typeof v !== typeof props.value) emit('set', v)
}
function cancel(e: Event): void {
  draft.value = propText(props.value)
  ;(e.target as HTMLElement).blur()
}
const fieldCls = 'tw:w-full tw:min-w-0 tw:h-24 tw:px-6 tw:border tw:border-transparent tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:outline-none tw:hover:bg-hover tw:focus:border-accent-line tw:focus:bg-field'
</script>

<template>
  <!-- a list of links (a note's chats): each a link, taken away by its cross; written as text — by «YAML» -->
  <div v-if="isLinkList(value)" class="tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:min-w-0 tw:py-2 tw:px-4">
    <span v-for="(item, i) in value" :key="item" class="tw:inline-flex tw:items-center tw:gap-2 tw:max-w-full tw:h-22 tw:pl-7 tw:pr-2 tw:rounded-full tw:bg-accent/12 tw:text-[12px]">
      <button type="button" class="tw:min-w-0 tw:truncate tw:p-0 tw:border-0 tw:bg-transparent tw:text-accent-fg tw:hover:underline" :title="propLinkOf(item)!.url" data-link @click="openUrl(propLinkOf(item)!.url)">{{ propLinkOf(item)!.label }}</button>
      <button type="button" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-dim tw:hover:bg-white/10 tw:hover:text-text" title="Убрать" @click="emit('set', value.filter((_, j) => j !== i))">
        <Icon name="x" :size="10" />
      </button>
    </span>
  </div>
  <label v-else-if="EDITORS[type].by === 'check'" class="tw:inline-flex tw:items-center tw:h-24 tw:px-6">
    <input type="checkbox" :checked="value === true" @change="emit('set', ($event.target as HTMLInputElement).checked)" />
  </label>
  <DateField v-else-if="EDITORS[type].by === 'date'" :model-value="propText(value)" @update:model-value="(v) => commit(v)" />
  <SuggestInput v-else-if="EDITORS[type].by === 'suggest'" v-model="draft" :options="propValues(name)" :class="fieldCls" placeholder="пусто" @commit="commit" @cancel="draft = propText(value)" />
  <input v-else v-model="draft" type="text" :class="fieldCls" :placeholder="EDITORS[type].hint ?? 'пусто'" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.stop="cancel" @blur="commit()" />
</template>
