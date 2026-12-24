<script setup lang="ts">
/**
 * Which chat the block shows: a list of one's chats (a shared note's — its space's), the freshest first, searched by
 * title and people; «Новый чат» at its top — a new empty one. ↑ ↓ Enter pick; Esc — closed.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { isComment, roomsByUpdate } from '@shared/transport/chat'
import Icon from '@renderer/components/Icon.vue'
import Popover from '@renderer/components/Popover.vue'
import { chatRooms } from '@renderer/lib/chat'

const props = defineProps<{ room: string; space?: string }>()
const emit = defineEmits<{ pick: [room: string]; fresh: [] }>()

const open = ref(false)
const btn = ref<HTMLElement>()
const field = ref<HTMLInputElement>()
const q = ref('')
/** The most rows listed (a search reaches the rest). */
const LIMIT = 100
const rooms = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean)
  const fits = (text: string) => words.every((w) => text.includes(w))
  return roomsByUpdate(chatRooms.value.filter((r) => r.space === props.space && !isComment(r) && fits(`${r.title} ${r.members.map((m) => m.name).join(' ')}`.toLowerCase()))).slice(0, LIMIT)
})
/** The row picked by the keys: -1 — «Новый чат», then the rooms. */
const at = ref(-1)
watch(q, () => (at.value = -1))
async function toggle(): Promise<void> {
  open.value = !open.value
  if (!open.value) return
  q.value = ''
  at.value = -1
  await nextTick()
  field.value?.focus()
}
function choose(i: number): void {
  open.value = false
  if (i < 0) return emit('fresh')
  const r = rooms.value[i]
  if (r && r.id !== props.room) emit('pick', r.id)
}
/** What the search field's keys do (each one handled goes no further). */
const KEYS = new Map<string, () => void>([
  ['ArrowDown', () => (at.value = Math.min(rooms.value.length - 1, at.value + 1))],
  ['ArrowUp', () => (at.value = Math.max(-1, at.value - 1))],
  ['Enter', () => choose(at.value)],
  ['Escape', () => (open.value = false)],
])
function onKey(e: KeyboardEvent): void {
  const act = KEYS.get(e.key)
  if (!act) return
  e.preventDefault()
  e.stopPropagation()
  act()
}
const when = (t?: number) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '')
const row = 'tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-30 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-left tw:whitespace-nowrap tw:hover:bg-hover tw:[&.at]:bg-accent/18'
</script>

<template>
  <span ref="btn" class="nb-edit tw:inline-flex tw:flex-none">
    <button class="tw:inline-flex tw:w-22 tw:h-22 tw:p-0 tw:items-center tw:justify-center tw:border-0 tw:rounded-full tw:bg-transparent tw:text-muted tw:hover:text-text tw:[&.on]:text-accent-fg" :class="{ on: open }" title="Показать здесь другой чат или новый" @mousedown.prevent @click="toggle"><Icon name="chevronDown" :size="13" /></button>
  </span>
  <Popover v-model:open="open" :anchor="btn" :width="320" align-left :esc="false" :max-height="(room) => Math.min(380, room)" class="tw:fixed tw:z-5000 tw:flex tw:flex-col tw:gap-4 tw:p-6 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop tw:text-[12.5px]">
    <input ref="field" v-model="q" class="tw:flex-none tw:h-28 tw:px-8 tw:border tw:border-line-control tw:rounded-r2 tw:bg-field tw:text-text tw:outline-none tw:focus:border-accent-line" placeholder="Поиск чата" spellcheck="false" @keydown="onKey" />
    <div class="tw:flex tw:flex-col tw:min-h-0 tw:overflow-auto">
      <button :class="[row, { at: at === -1 }]" @mousedown.prevent @click="choose(-1)"><Icon name="plus" :size="13" class="tw:flex-none tw:text-muted" />Новый чат</button>
      <button v-for="(r, i) in rooms" :key="r.id" :class="[row, { at: at === i }]" :title="r.members.map((m) => m.name).join(', ')" @mousedown.prevent @click="choose(i)">
        <Icon name="chat" :size="13" class="tw:flex-none tw:text-muted" />
        <span class="tw:min-w-0 tw:truncate" :class="{ 'tw:text-accent-fg': r.id === room }">{{ r.title || 'Чат' }}</span>
        <span class="tw:flex-none tw:ml-auto tw:text-muted tw:text-[11px]">{{ when(r.last?.at ?? r.createdAt) }}</span>
      </button>
      <span v-if="!rooms.length" class="tw:py-8 tw:px-8 tw:text-muted">{{ q ? 'Не нашлось' : 'Других чатов нет' }}</span>
    </div>
  </Popover>
</template>
