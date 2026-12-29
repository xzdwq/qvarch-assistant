<script setup lang="ts">
/** A key combination: a press on the field, then the keys themselves; Esc — left as it was. */
import { onBeforeUnmount, ref } from 'vue'
import { DEFAULT_DICTATION_HOTKEY, hotkeyLabel, hotkeyOf, hotkeyProblem } from '@shared/voice/hotkey'
import Icon from '@renderer/components/Icon.vue'

defineProps<{ disabled?: boolean }>()
const hotkey = defineModel<string>({ required: true })
const taking = ref(false)
const problem = ref('')

/** Taking the keys: the present combination does nothing meanwhile. */
function take(on: boolean): void {
  if (taking.value === on) return
  taking.value = on
  problem.value = ''
  window.qa.dictationTell({ type: 'keyCapture', on })
}
function onKey(e: KeyboardEvent): void {
  if (!taking.value) return
  e.preventDefault()
  e.stopPropagation()
  if (e.code === 'Escape') return take(false)
  const next = hotkeyOf({ code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey })
  if (!next) return
  problem.value = hotkeyProblem(next) ?? ''
  if (problem.value) return
  take(false)
  set(next)
}
function set(next: string): void {
  if (next !== hotkey.value) hotkey.value = next
}
onBeforeUnmount(() => take(false))
</script>

<template>
  <span class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
    <button
      type="button"
      class="tw:flex-none tw:min-w-160 tw:h-30 tw:py-0 tw:px-12 tw:border tw:border-border-2 tw:rounded-r2 tw:bg-field tw:text-text tw:text-[12.5px] tw:hover:enabled:border-accent tw:disabled:opacity-50 tw:[&.on]:border-accent tw:[&.on]:text-accent-fg"
      :class="{ on: taking }"
      :disabled="disabled"
      title="Нажмите, затем — новое сочетание"
      @click="take(!taking)"
      @keydown="onKey"
      @blur="take(false)"
    >
      {{ taking ? 'Нажмите сочетание…' : hotkeyLabel(hotkey) }}
    </button>
    <button v-if="hotkey !== DEFAULT_DICTATION_HOTKEY" type="button" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-30 tw:h-30 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" :title="`Вернуть ${hotkeyLabel(DEFAULT_DICTATION_HOTKEY)}`" :disabled="disabled" @click="set(DEFAULT_DICTATION_HOTKEY)"><Icon name="undo" :size="13" /></button>
    <button v-if="hotkey" type="button" class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-30 tw:h-30 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text" title="Без сочетания" :disabled="disabled" @click="set('')"><Icon name="x" :size="13" /></button>
    <span v-if="problem" class="tw:min-w-0 tw:truncate tw:text-down-fg">{{ problem }}</span>
  </span>
</template>
