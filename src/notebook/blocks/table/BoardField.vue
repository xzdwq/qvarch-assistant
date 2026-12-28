<script setup lang="ts">
/** A text typed right on a board — a card's, a new card's, a new lane's name: Enter or a click elsewhere — put, Esc — left as it was. */
import { onMounted, ref } from 'vue'

const props = defineProps<{ text?: string; placeholder?: string }>()
const emit = defineEmits<{ put: [text: string]; leave: [] }>()
const field = ref<HTMLTextAreaElement>()
/** (Enter puts it and the field goes: its blur is not another answer) */
let done = false
function finish(put: boolean): void {
  if (done) return
  done = true
  const text = field.value?.value ?? ''
  if (put && text !== (props.text ?? '')) emit('put', text)
  emit('leave')
}
function onEnter(e: KeyboardEvent): void {
  if (e.shiftKey) return
  e.preventDefault()
  finish(true)
}
onMounted(() => {
  field.value?.focus()
  field.value?.select()
})
</script>

<template>
  <textarea ref="field" class="tw:block tw:flex-none tw:w-full tw:min-h-30 tw:py-6 tw:px-8 tw:border tw:border-accent tw:rounded-r2 tw:bg-bg tw:text-text tw:text-[12.5px] tw:leading-[1.4] tw:resize-none tw:field-sizing-content tw:outline-none" rows="1" spellcheck="false" :value="text" :placeholder="placeholder" @keydown.enter="onEnter" @keydown.esc.prevent.stop="finish(false)" @blur="finish(true)"></textarea>
</template>
