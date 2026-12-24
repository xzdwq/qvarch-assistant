<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import type { PopoverPoint } from '@renderer/lib/usePopover'
import { presetItemTitle, type PresetItem } from '@nb/commands/notePresets'

/**
 * An item of the template, right-clicked: put in at the cursor; a text item — its text edited and its kind switched
 * (a line of its own / a word glued to the line before); removed.
 */
const props = defineProps<{ item?: PresetItem; at?: PopoverPoint }>()
const emit = defineEmits<{ close: []; change: [item: PresetItem]; remove: [id: string]; insert: [item: PresetItem] }>()
const open = computed({ get: () => !!props.item, set: (v) => !v && emit('close') })
const input = ref<HTMLInputElement>()
const text = ref('')
watch(
  () => props.item,
  async (i) => {
    text.value = i && i.kind !== 'component' ? i.text : ''
    await nextTick()
    input.value?.select()
  },
)
function save(): void {
  const i = props.item
  if (i && i.kind !== 'component' && text.value !== i.text) emit('change', { ...i, text: text.value })
}
function setKind(kind: 'line' | 'word'): void {
  const i = props.item
  if (i && i.kind !== 'component' && (i.kind !== kind || text.value !== i.text)) emit('change', { id: i.id, kind, text: text.value })
}
const ROW = 'tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-text tw:whitespace-nowrap tw:hover:not-[&.on]:bg-hover tw:[&.on]:bg-accent/16 tw:[&.on]:text-accent-fg tw:disabled:opacity-45'
</script>

<template>
  <Popover v-model:open="open" :anchor="at" :width="230" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-2 tw:p-6 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <template v-if="item">
      <span class="tw:flex-none tw:px-6 tw:pb-2 tw:text-muted tw:text-[11px] tw:truncate">{{ presetItemTitle(item) }}</span>
      <template v-if="item.kind !== 'component'">
        <input
          ref="input"
          v-model="text"
          class="tw:flex-none tw:h-26 tw:px-8 tw:border tw:border-line-field tw:rounded-r2 tw:bg-field tw:text-text tw:outline-none tw:focus:border-accent"
          placeholder="Пусто — пустая строка"
          spellcheck="false"
          @change="save"
          @keydown.enter.prevent="save(), emit('close')"
        />
        <div class="tw:flex tw:flex-none tw:items-center tw:gap-2">
          <button :class="[ROW, { on: item.kind === 'line' }]" class="tw:flex-1" title="Своя строка" @click="setKind('line')"><Icon name="pilcrow" :size="13" />Строка</button>
          <button :class="[ROW, { on: item.kind === 'word' }]" class="tw:flex-1" :disabled="!text" title="Приклеится к строке перед ним" @click="setKind('word')"><Icon name="quote" :size="13" />Слово</button>
        </div>
        <span class="tw:flex-none tw:h-1 tw:my-3 tw:bg-border"></span>
      </template>
      <button :class="ROW" title="Вставить у курсора" @click="save(), emit('insert', item.kind === 'component' ? item : { ...item, text }), emit('close')"><Icon name="plus" :size="13" />Вставить у курсора</button>
      <button :class="ROW" class="tw:hover:text-down-fg" @click="emit('remove', item.id), emit('close')"><Icon name="trash" :size="13" />Убрать из шаблона</button>
    </template>
  </Popover>
</template>
