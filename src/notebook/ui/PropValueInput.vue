<script setup lang="ts">
/**
 * One property's value in the properties' panel, edited as its type asks: yes/no — a box; a text — a field with the
 * values the other notes have; a date — typed or picked in the calendar; a number — a field; a list — chips, texts
 * and links mixed (ListChipsInput: the app's links offered, Enter adds one). Written on Enter or leaving the field;
 * Esc — back to what it was.
 */
import { ref, watch } from 'vue'
import { propFromText, propText, type PropType, type PropValue } from '@shared/notebook/noteProps'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import DateField from '@renderer/components/DateField.vue'
import { propValues } from '../workspace/notePropsIndex'
import ListChipsInput from './ListChipsInput.vue'

const props = defineProps<{ name: string; type: PropType; value: PropValue }>()
const emit = defineEmits<{ set: [v: PropValue]; chat: [room: string, title: string] }>()

/** How each type is edited. */
const EDITORS: Record<PropType, { by: 'check' | 'suggest' | 'date' | 'field' | 'chips'; hint?: string }> = {
  text: { by: 'suggest' },
  number: { by: 'field', hint: 'число' },
  check: { by: 'check' },
  date: { by: 'date' },
  list: { by: 'chips' },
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
  <!-- a list: chips; a chat's — put into the note by its chip's button -->
  <ListChipsInput v-if="EDITORS[type].by === 'chips' && Array.isArray(value)" :name="name" :value="value" with-chat @set="(v) => emit('set', v)" @chat="(r, t) => emit('chat', r, t)" />
  <label v-else-if="EDITORS[type].by === 'check'" class="tw:inline-flex tw:items-center tw:h-24 tw:px-6">
    <input type="checkbox" :checked="value === true" @change="emit('set', ($event.target as HTMLInputElement).checked)" />
  </label>
  <DateField v-else-if="EDITORS[type].by === 'date'" :model-value="propText(value)" @update:model-value="(v) => commit(v)" />
  <SuggestInput v-else-if="EDITORS[type].by === 'suggest'" v-model="draft" :options="propValues(name)" :class="fieldCls" placeholder="пусто" @commit="commit" @cancel="draft = propText(value)" />
  <input v-else v-model="draft" type="text" :class="fieldCls" :placeholder="EDITORS[type].hint ?? 'пусто'" @keydown.enter.prevent="($event.target as HTMLElement).blur()" @keydown.esc.stop="cancel" @blur="commit()" />
</template>
