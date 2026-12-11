<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { PRESET_COMMANDS, type PresetItemDraft } from '@nb/commands/notePresets'
import { COMPONENT_GROUP_OF, COMPONENT_GROUP_TITLE, COMPONENT_GROUPS } from '@nb/editor/toolbar/toolbarItems'
import type { NoteCommandId } from '@nb/commands/registry'

/**
 * «+» at the bottom of the templates' panel: what to add to the template — a line of text (Enter) or a word glued
 * to the line before it (Ctrl+Enter), an empty line, a component (the «@» commands a template can hold, by groups).
 */
const emit = defineEmits<{ add: [item: PresetItemDraft] }>()
const btn = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const open = ref(false)
const text = ref('')

const groups = computed(() =>
  COMPONENT_GROUPS.map((g) => ({ id: g, title: COMPONENT_GROUP_TITLE[g], commands: PRESET_COMMANDS.filter((c) => COMPONENT_GROUP_OF[c.id as NoteCommandId] === g) })).filter((g) => g.commands.length),
)
async function toggle(): Promise<void> {
  open.value = !open.value
  if (!open.value) return
  text.value = ''
  await nextTick()
  input.value?.focus()
}
/** Added; the menu stays open — a few in a row (the field cleared for the next). */
function add(item: PresetItemDraft): void {
  emit('add', item)
  text.value = ''
  input.value?.focus()
}
function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Enter') return
  e.preventDefault()
  const word = e.ctrlKey || e.metaKey
  if (word && !text.value) return
  add(word ? { kind: 'word', text: text.value } : { kind: 'line', text: text.value })
}
const ROW = 'tw:flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-left tw:text-text tw:whitespace-nowrap tw:hover:bg-hover tw:disabled:opacity-45 tw:disabled:hover:bg-transparent'
</script>

<template>
  <button
    ref="btn"
    class="tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:cursor-pointer tw:hover:bg-white/8 tw:hover:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg"
    :class="{ on: open }"
    title="Добавить в шаблон: строку, слово, пустую строку, компонент"
    @mousedown.prevent
    @click="toggle"
  >
    <Icon name="plus" :size="14" />
  </button>
  <Popover v-model:open="open" :anchor="btn" :width="250" align-left class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-2 tw:max-h-[min(520px,80vh)] tw:p-6 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <input
      ref="input"
      v-model="text"
      class="tw:flex-none tw:h-26 tw:px-8 tw:border tw:border-border tw:rounded-r2 tw:bg-field tw:text-text tw:outline-none tw:focus:border-accent"
      placeholder="Текст: Enter — строка, Ctrl+Enter — слово"
      spellcheck="false"
      @keydown="onKey"
    />
    <div class="tw:flex tw:flex-none tw:items-center tw:gap-2 tw:mt-2">
      <button :class="ROW" class="tw:flex-1" :title="text ? `Строка «${text}»` : 'Пустая строка'" @click="add({ kind: 'line', text })"><Icon name="pilcrow" :size="13" />{{ text ? 'Строка' : 'Пустая строка' }}</button>
      <button :class="ROW" class="tw:flex-1" :disabled="!text" :title="text ? `Слово «${text}» — приклеится к строке перед ним` : 'Напишите слово'" @click="add({ kind: 'word', text })"><Icon name="quote" :size="13" />Слово</button>
    </div>
    <span class="tw:flex-none tw:h-1 tw:my-3 tw:bg-border"></span>
    <div class="tw:flex tw:flex-col tw:gap-1 tw:min-h-0 tw:overflow-y-auto">
      <template v-for="g in groups" :key="g.id">
        <span class="tw:flex-none tw:pt-4 tw:px-6 tw:pb-2 tw:text-muted tw:text-[11px]">{{ g.title }}</span>
        <button v-for="c in g.commands" :key="c.id" :class="ROW" :title="c.hint" @click="add({ kind: 'component', command: c.id as NoteCommandId })"><Icon :name="c.icon" :size="13" /><span class="tw:min-w-0 tw:truncate">{{ c.title }}</span></button>
      </template>
    </div>
  </Popover>
</template>
