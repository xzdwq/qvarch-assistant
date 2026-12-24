<script setup lang="ts">
/**
 * A chat of the transport server in the note: the room's messages live, the input under them. The same room in two
 * notes is the same chat. Read as it is shown: on screen, unfolded and with the window in front; folded — its head
 * only, with the count of what is unread.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CHAT_ROWS, chatRoomOf, heldTitleOf, ROW_PX, rowsOf, withChatRoom, withChatShown, withoutHeldTitle, withRows } from './model'
import { newNoteChat } from './newNoteChat'
import { provideNotNoteText } from '../../ui/blockReadonly'
import ChatSwitcher from './ChatSwitcher.vue'
import { remoteError } from '@shared/remoteError'
import { spaceOfPath } from '@nb/workspace/sharedDocs'
import RowsGrip from './RowsGrip.vue'
import { mayWriteIn } from './roomRights'
import Icon from '@renderer/components/Icon.vue'
import { unreadOf } from '@shared/transport/chat'
import { branchesOf, chatOnline, chatRooms, holdRoom, isHeld, roomOf, showRoom, watchRoom } from '@renderer/lib/chat'
import { isFolded, setFolded } from './foldedChats'
import { useTransport } from '@renderer/lib/transport'
import ChatHeader from './ChatHeader.vue'
import ChatThread from './ChatThread.vue'
import { agentPanelIfAny } from '@renderer/app/agent/agentPanelContext'

/** `fill` — as tall as the place it is in (a panel of its own: no height of its block, no edge to drag). */
const props = defineProps<{ src: string; path?: string; onChange?: (src: string) => void; fill?: boolean }>()
provideNotNoteText()
const roomId = computed(() => chatRoomOf(props.src))
const room = computed(() => chatRooms.value.find((r) => r.id === roomId.value))
/** A main conversation shows its branches' messages too (the whole feed of its people). */
const branches = computed(() => (room.value ? branchesOf(room.value.id).map((r) => r.id) : []))
const transport = useTransport()
/** A chat's origin opens beside the note (in the chat panel): the block keeps its own chat. */
const panel = agentPanelIfAny()
const error = ref('')
/** The messages' height in lines: as the block keeps it; while its edge is dragged — as dragged. */
const rows = ref(rowsOf(props.src, CHAT_ROWS))
watch(
  () => props.src,
  (s) => (rows.value = rowsOf(s, CHAT_ROWS)),
)

/** Why there is nothing to show (none — the chat is shown). */
const notice = computed(() => {
  if (!roomId.value) return 'В блоке не указан чат (room: …)'
  if (room.value) return ''
  if (transport.value.status === 'off') return 'Сервер не подключён — Настройки → Сервер и чат'
  // (the server's chats seen before are kept on the computer: only a chat never opened here waits for the server)
  if (!chatOnline.value) return 'Нет связи с сервером, а этот чат ещё не открывался на этом компьютере — он появится, когда будет связь'
  return 'Этого чата нет среди ваших: он удалён или вас в нём нет'
})
/** The chat shown with no server: what becomes of what one writes. */
const offline = computed(() => {
  if (!room.value) return ''
  if (isHeld(room.value.id)) return 'Чат на этом компьютере · добавите человека — перейдёт на сервер со всей историей'
  if (chatOnline.value) return ''
  const later = transport.value.status === 'off' ? 'когда сервер будет подключён (Настройки → Сервер и чат)' : 'когда появится связь'
  return `Нет связи — ИИ отвечает и так, сообщения уйдут на сервер, ${later}`
})

// a chat made with no server: held here by its block (its title in it) until the server makes it — then the title goes
watch(
  () => [roomId.value, heldTitleOf(props.src), chatRooms.value.length] as const,
  ([id, title]) => title && id && !room.value && holdRoom(id, title),
  { immediate: true },
)
watch(
  () => !!heldTitleOf(props.src) && !!room.value && !isHeld(roomId.value),
  (made) => made && props.onChange?.(withoutHeldTitle(props.src)),
  { immediate: true },
)
watch(
  () => [roomId.value, chatOnline.value, !!room.value],
  () => {
    if (!room.value) return
    error.value = ''
    showRoom(roomId.value).catch((e: Error) => (error.value = e.message))
  },
  { immediate: true },
)

// ---------- which chat it shows: another one of the note's place, or a new empty one ----------
/** A shared note's chats are its space's (a plain note's — of no space). */
const space = computed(() => (props.path ? spaceOfPath(props.path)?.id : undefined))
/** In a note it can be written to: the chat may be changed. */
const switchable = computed(() => !!props.path && !!props.onChange)
const showChat = (id: string) => props.onChange?.(withChatShown(props.src, id))
async function freshChat(): Promise<void> {
  error.value = ''
  try {
    const made = await newNoteChat(props.path!)
    props.onChange?.(withChatShown(props.src, made.id, made.held))
  } catch (e) {
    error.value = remoteError(e)
  }
}

// ---------- folded: the head only, its unread count (read anywhere — in the island too — it follows) ----------
const folded = computed(() => !!roomId.value && isFolded(roomId.value))
const unread = computed(() => [room.value, ...branches.value.map(roomOf)].reduce((n, r) => n + (r ? unreadOf(r) : 0), 0))

/** On screen and unfolded — the room is watched (its messages read as they come). */
const el = ref<HTMLElement>()
let seen = ''
let onScreen = false
const see = (on: boolean) => {
  onScreen = on
  if (seen) watchRoom(seen, false)
  seen = on && !folded.value ? roomId.value : ''
  if (seen) watchRoom(seen, true)
}
const io = new IntersectionObserver((es) => see(es.some((e) => e.isIntersecting)))
onMounted(() => el.value && io.observe(el.value))
watch([roomId, folded], () => see(onScreen))
onBeforeUnmount(() => {
  io.disconnect()
  see(false)
})
</script>

<template>
  <!-- the frame measures itself: a narrow chat keeps only thin edges -->
  <div ref="el" class="nb-live tw:@container/chat tw:border tw:border-border tw:rounded-[18px] tw:bg-panel" :class="{ 'tw:flex tw:flex-col tw:h-full tw:min-h-0': fill }">
  <div class="tw:flex tw:flex-col tw:gap-6 tw:pt-8 tw:px-10 tw:@max-[450px]/chat:px-4 tw:pb-8" :class="{ 'tw:flex-1 tw:min-h-0': fill }">
    <ChatHeader v-if="room" :room="room" :folded="folded" :unread="unread" @fold="(on) => setFolded(room!.id, on)" @switched="(id) => onChange?.(withChatRoom(src, id))" @origin="(id) => panel?.show(id)">
      <template #title-tools><ChatSwitcher v-if="switchable" :room="roomId" :space="space" @pick="showChat" @fresh="freshChat" /></template>
    </ChatHeader>
    <span v-else class="tw:inline-flex tw:items-center tw:gap-6 tw:text-muted tw:text-[12.5px]"><Icon name="chat" :size="14" />Чат<ChatSwitcher v-if="switchable" :room="roomId" :space="space" @pick="showChat" @fresh="freshChat" /></span>
    <template v-if="!folded">
      <span v-if="offline" class="tw:text-muted tw:text-[11.5px]">{{ offline }}</span>
      <p v-if="notice" class="tw:my-6 tw:text-muted tw:text-[13px]">{{ notice }}</p>
      <ChatThread v-if="room" :room="room.id" :also="branches" :height="fill ? undefined : rows * ROW_PX" :readonly="!mayWriteIn(room)" />
      <span v-if="error" class="tw:text-down-fg tw:text-[12px]">{{ error }}</span>
      <RowsGrip v-if="room && !fill" :rows="rows" @drag="(n) => (rows = n)" @done="(n) => onChange?.(withRows(src, n))" />
    </template>
  </div>
  </div>
</template>
