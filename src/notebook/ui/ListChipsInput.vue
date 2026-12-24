<script setup lang="ts">
/**
 * A list edited as chips: each item a chip (a text, or a link — opened by a click), taken away by its cross; the
 * field after them adds one. Typing opens the picker: the values the other notes have here, then a group per source
 * of the app's links (linkSources) — a search through all of them. Enter — the current pick, or the text typed (one
 * item: a comma is part of it); a pasted text — an item per line; leaving the field — what was typed is added too.
 * Esc — the picker closed first, then the field left.
 */
import { computed, ref } from 'vue'
import { listItemLabel, listItemsFromText, withListItems } from '@shared/notebook/listItems'
import Popover from '@renderer/components/Popover.vue'
import { hasWords, queryWords } from '@nb/linkSources/linkSource'
import { propValues } from '../workspace/notePropsIndex'
import ListChip from './ListChip.vue'
import LinkPickMenu from './LinkPickMenu.vue'
import { useLinkPicks, type PickGroup } from './useLinkPicks'

const props = defineProps<{ value: readonly string[]; name: string; withChat?: boolean }>()
const emit = defineEmits<{ set: [v: string[]]; chat: [room: string, title: string] }>()

const typed = ref('')
const open = ref(false)
const box = ref<HTMLElement>()
const field = ref<HTMLInputElement>()

/** The values the other notes have in this property (that the query names). */
function otherValues(q: string): PickGroup[] {
  const w = queryWords(q)
  const picks = propValues(props.name)
    .filter((v) => hasWords(`${listItemLabel(v)} ${v}`, w))
    .map((v) => ({ label: listItemLabel(v), item: v }))
  return [{ key: 'values', title: 'Значения в других заметках', icon: 'list', picks }]
}
const { groups, currentPick, current, move } = useLinkPicks(typed, open, () => props.value, otherValues)
const menuOpen = computed({ get: () => open.value && groups.value.length > 0, set: (v) => void (v || (open.value = false)) })

function add(items: readonly string[]): void {
  const next = withListItems(props.value, items)
  if (next.length !== props.value.length) emit('set', next)
}
function addTyped(): void {
  add(listItemsFromText(typed.value))
  typed.value = ''
}
/** What the field's keys do (each one handled stops its default and goes no further). */
const KEY_ACTIONS = new Map<string, () => void>([
  ['ArrowDown', () => ((open.value = true), move(1))],
  ['ArrowUp', () => ((open.value = true), move(-1))],
  ['Enter', () => (menuOpen.value && currentPick.value ? (add([currentPick.value.item]), (typed.value = '')) : addTyped())],
  ['Escape', () => (menuOpen.value ? (open.value = false) : ((typed.value = ''), field.value?.blur()))],
])
function onKey(e: KeyboardEvent): void {
  const action = KEY_ACTIONS.get(e.key)
  if (!action || field.value?.readOnly) return
  e.preventDefault()
  e.stopPropagation()
  action()
}
/** A pasted text of several lines: an item each (one line — typed into the field as usual). */
function onPaste(e: ClipboardEvent): void {
  const text = e.clipboardData?.getData('text/plain') ?? ''
  if (!/\r?\n/.test(text.trim())) return
  e.preventDefault()
  add(listItemsFromText(`${typed.value}${text}`))
  typed.value = ''
}
function onBlur(): void {
  open.value = false
  addTyped()
}
const remove = (i: number) => emit('set', props.value.filter((_, j) => j !== i))
</script>

<template>
  <div ref="box" class="tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:min-w-0 tw:min-h-24 tw:py-1 tw:px-4 tw:border tw:border-transparent tw:rounded-r2 tw:cursor-text tw:hover:bg-hover tw:focus-within:border-accent-line tw:focus-within:bg-field" @click.self="field?.focus()">
    <ListChip v-for="(item, i) in value" :key="item" :item="item" removable :with-chat="withChat" @remove="remove(i)" @chat="(r, t) => emit('chat', r, t)" />
    <input
      ref="field"
      v-model="typed"
      type="text"
      spellcheck="false"
      autocomplete="off"
      class="tw:flex-1 tw:min-w-80 tw:h-22 tw:p-0 tw:border-0 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:outline-none"
      :placeholder="value.length ? '' : 'пусто'"
      title="Enter — добавить; выбор из списка — ссылка"
      @focus="open = !field?.readOnly"
      @input="((open = true), (current = -1))"
      @keydown="onKey"
      @paste="onPaste"
      @blur="onBlur"
    />
    <Popover v-model:open="menuOpen" :anchor="box" :width="(el) => Math.max(280, el.offsetWidth)" align-left :esc="false" :max-height="(room) => Math.min(340, room)" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
      <LinkPickMenu :groups="groups" :current="current" @pick="(item) => (add([item]), (typed = ''))" />
    </Popover>
  </div>
</template>
