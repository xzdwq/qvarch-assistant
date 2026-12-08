<script setup lang="ts">
/**
 * A chat looked at whole over the notes (one picked in the chats' side that is in no note yet): read it, write in it,
 * then decide — a note made for it, a fork of it, or deleted. Esc / ✕ — back to the notes.
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import Icon from '@renderer/components/Icon.vue'
import { chatRooms } from '@renderer/lib/chat'
import { homeless } from '@nb/workspace/treeFacts'
import { chatMd } from '@nb/blocks/chat/model'
import BlockChat from '@nb/blocks/chat/BlockChat.vue'
import { chatPreview, useChatRoomActions } from './useChatRoomActions'

const acts = useChatRoomActions()
const room = computed(() => chatRooms.value.find((r) => r.id === chatPreview.value))
// (the same block's text as long as the chat is the same: the block is not made again on a rename)
const src = computed(() => (room.value ? chatMd(room.value.id, room.value.title) : ''))
const close = () => (chatPreview.value = '')
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && !e.defaultPrevented) close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const btn = 'tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:h-26 tw:py-0 tw:px-9 tw:border tw:border-border-2 tw:rounded-[6px] tw:bg-transparent tw:text-text-2 tw:text-[12px] tw:whitespace-nowrap tw:hover:bg-hover tw:hover:text-text'
const iconBtn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[6px] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text'
</script>

<template>
  <div v-if="room" class="tw:absolute tw:inset-0 tw:z-6 tw:flex tw:flex-col tw:min-w-0 tw:bg-bg">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:h-40 tw:px-12 tw:border-b tw:border-border tw:whitespace-nowrap">
      <Icon name="chat" :size="14" class="tw:flex-none tw:text-muted" />
      <b class="tw:min-w-0 tw:truncate tw:text-text tw:text-[13px] tw:font-semibold">{{ room.title }}</b>
      <span v-if="room.forkOf" class="tw:flex-none tw:text-muted tw:text-[11.5px]">форк</span>
      <span v-if="homeless(room)" class="tw:flex-none tw:py-1 tw:px-7 tw:rounded-[10px] tw:bg-warn/15 tw:text-warn-fg tw:text-[11px]">не в заметке</span>
      <span class="tw:flex-1"></span>
      <button v-if="homeless(room)" :class="btn" :title="`Новая заметка ${acts.where()} с этим чатом`" @click="acts.makeNote(room)"><Icon name="filePlus" :size="13" />Создать заметку</button>
      <button :class="iconBtn" title="Форк: новый чат с этой историей — пойдёт своим путём" @click="acts.fork(room)"><Icon name="fork" :size="14" /></button>
      <button :class="iconBtn" class="tw:hover:text-down-fg" :title="room.members.length > 1 ? 'Выйти из чата' : 'Удалить чат'" @click="acts.remove(room)"><Icon name="trash" :size="14" /></button>
      <button :class="iconBtn" title="Закрыть (Esc)" @click="close"><Icon name="x" :size="14" /></button>
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-auto tw:p-12">
      <BlockChat :key="room.id" :src="src" />
    </div>
  </div>
</template>
