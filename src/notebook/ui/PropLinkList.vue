<script setup lang="ts">
/**
 * A property that is a list of links (the chats a note is given to): each a link (a chat's under its title now) —
 * opened by a click, taken away by its cross; a chat's — put into the note as its component by the button beside it;
 * «+» — one more typed or picked (one's chats offered for `chats`, the other notes' values otherwise).
 */
import { computed, nextTick, ref } from 'vue'
import { propLinkOf } from '@shared/notebook/noteProps'
import { parseChatLink } from '@shared/notebook/links'
import { CHAT_DOCS_PROP, linkItemFrom } from '@shared/agent/chatDoc'
import Icon from '@renderer/components/Icon.vue'
import SuggestInput from '@renderer/components/SuggestInput.vue'
import { openUrl } from '@renderer/lib/links'
import { chatRooms, roomOf } from '@renderer/lib/chat'
import { propValues } from '../workspace/notePropsIndex'

const props = defineProps<{ name: string; value: readonly string[] }>()
const emit = defineEmits<{ set: [v: string[]]; chat: [room: string, title: string] }>()

/** An item as shown: its link, a chat's under the chat's title now. */
const shown = computed(() =>
  props.value.map((item) => {
    const link = propLinkOf(item)
    const room = link ? parseChatLink(link.url) : undefined
    return { item, url: link?.url ?? item, label: (room && roomOf(room)?.title) || link?.label || item, room }
  }),
)
const adding = ref(false)
const typed = ref('')
const box = ref<HTMLElement>()
/** What «+» offers: one's chats for the chats' property, the values the other notes have otherwise. */
const options = computed(() => (isChats.value ? chatRooms.value.map((r) => r.title) : propValues(props.name)))
async function startAdd(): Promise<void> {
  adding.value = true
  typed.value = ''
  await nextTick()
  box.value?.querySelector('input')?.focus()
}
function add(text: string): void {
  adding.value = false
  const item = linkItemFrom(text, chatRooms.value)
  if (item && !props.value.includes(item)) emit('set', [...props.value, item])
}
const isChats = computed(() => props.name === CHAT_DOCS_PROP)
const icon = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-full tw:bg-transparent tw:text-dim tw:hover:bg-white/10 tw:hover:text-text'
</script>

<template>
  <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:min-w-0 tw:py-2 tw:px-4">
    <span v-for="(s, i) in shown" :key="s.item" class="tw:inline-flex tw:items-center tw:gap-2 tw:max-w-full tw:h-22 tw:pl-7 tw:pr-2 tw:rounded-full tw:bg-accent/12 tw:text-[12px]">
      <button type="button" class="tw:min-w-0 tw:truncate tw:p-0 tw:border-0 tw:bg-transparent tw:text-accent-fg tw:hover:underline" :title="s.url" data-link @click="openUrl(s.url)">{{ s.label }}</button>
      <button v-if="s.room" type="button" :class="icon" title="Вставить этот чат в заметку — под свойствами (уже есть — перейти к нему)" @click="emit('chat', s.room, s.label)"><Icon name="chat" :size="10" /></button>
      <button type="button" :class="icon" title="Убрать" @click="emit('set', value.filter((_, j) => j !== i))"><Icon name="x" :size="10" /></button>
    </span>
    <span v-if="adding" ref="box" class="tw:inline-flex tw:min-w-160">
      <SuggestInput v-model="typed" :options="options" class="tw:w-full tw:h-22 tw:px-6 tw:border tw:border-accent-line tw:rounded-full tw:bg-field tw:text-text tw:text-[12px] tw:outline-none" :placeholder="isChats ? 'чат или ссылка' : 'ссылка или текст'" @commit="add" @cancel="adding = false" />
    </span>
    <button v-else type="button" :class="icon" class="tw:w-22 tw:h-22" :title="isChats ? 'Добавить чат или ссылку' : 'Добавить элемент'" @click="startAdd"><Icon name="plus" :size="11" /></button>
  </div>
</template>
