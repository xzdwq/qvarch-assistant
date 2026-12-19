<script setup lang="ts">
/**
 * The notes side as the chats: every conversation (its branches and forks under it), the shared notes' chats, the
 * comments. A click shows the chat over the notes (slid out from this side; the same click again — put away); a double
 * click opens it where it lives.
 */
import { computed } from 'vue'
import { chatRooms, feedRoom } from '@renderer/lib/chat'
import ChatRoomList from '@nb/ui/ChatRoomList.vue'
import { chatPreview, useChatRoomActions } from './useChatRoomActions'

const acts = useChatRoomActions()
const picked = computed(() => [feedRoom.value, chatPreview.value].filter(Boolean))
</script>

<template>
  <ChatRoomList :rooms="chatRooms" :picked="picked" :acts="acts" draft-key="sidechats:search" empty="Чатов пока нет — наберите «@чат» в любой заметке" @pick="acts.togglePreview" />
</template>
