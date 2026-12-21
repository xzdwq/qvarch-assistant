<script setup lang="ts">
/**
 * The chat with one's agents and people, from any section (the logo opens it): one's own chats or every chat (the
 * feed), and the chat picked — written in right here. Docked on the left (the sections narrowed beside it, its right
 * edge dragged) or over the screen (Esc puts it away when it is the last thing opened; a click elsewhere does not —
 * the agent's work stays in sight).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clampPanelWidth } from '@shared/agent/panel'
import { chatRooms, feedRoom } from '@renderer/lib/chat'
import { useEscLayer } from '@renderer/lib/usePopover'
import { useFlash } from '@renderer/lib/useFlash'
import { appZoom } from '@renderer/lib/appZoom'
import { ownRooms } from '@renderer/lib/ownChats'
import { chatMd } from '@nb/blocks/chat/model'
import BlockChat from '@nb/blocks/chat/BlockChat.vue'
import ChatRoomList from '@nb/ui/ChatRoomList.vue'
import { chatRoomActions } from '@nb/workspace/chatRoomActions'
import AgentPanelHeader from './AgentPanelHeader.vue'
import AgentPlaces from './AgentPlaces.vue'
import AgentsAtWork from './AgentsAtWork.vue'
import ChatDocPane from './chatDoc/ChatDocPane.vue'
import { placeOf } from '@renderer/lib/agent/places'
import { placeName } from '@shared/agent/places'
import { useAgentPanel } from './agentPanelContext'

const p = useAgentPanel()
const room = computed(() => (p.room.value ? chatRooms.value.find((r) => r.id === p.room.value) : undefined))
// (the same block's text as long as the chat is the same: the block is not made again on a rename)
const src = computed(() => (room.value ? chatMd(room.value.id, room.value.title) : ''))
const docked = computed(() => p.mode.value === 'docked')

const { shown: said, flash: say } = useFlash<string>(4000)
const acts = chatRoomActions({
  say,
  targetDir: () => '',
  show: (id) => p.show(id),
  hide: () => (p.room.value = undefined),
  shown: () => p.room.value ?? '',
})
// (a word from outside — a chat's link that opens nothing: said here once)
watch(
  p.notice,
  (n) => {
    if (!n) return
    say(n)
    p.notice.value = ''
  },
  { immediate: true },
)
/** One's own chats by project: the folder of the computer each works in (none — «Без папки»). */
const projectOf = (r: { id: string }) => {
  const place = placeOf(r.id)
  return place ? placeName(place) : ''
}
const picked = computed(() => [feedRoom.value, p.room.value ?? ''].filter(Boolean))

useEscLayer(
  computed(() => p.open.value && !docked.value),
  () => (p.open.value = false),
)

// ---------- its width: the right edge dragged, kept on this computer (once the drag ends) ----------
const el = ref<HTMLElement>()
/** The width while dragged (kept only when let go). */
const dragged = ref<number>()
/** The window's width: the panel kept narrower than it as it is resized. */
const windowW = ref(window.innerWidth)
const onResize = () => (windowW.value = window.innerWidth)
onMounted(() => {
  window.addEventListener('resize', onResize)
  p.mounted()
})
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
function onGrip(e: PointerEvent): void {
  if (e.button !== 0) return
  const grip = e.currentTarget as HTMLElement
  const left = el.value?.getBoundingClientRect().left ?? 0
  grip.setPointerCapture(e.pointerId)
  const move = (m: PointerEvent) => (dragged.value = clampPanelWidth(m.clientX - left, windowW.value))
  // (let go, cancelled, the capture lost: the drag ends all the same)
  const end = () => {
    if (dragged.value !== undefined) p.width.value = dragged.value
    dragged.value = undefined
    grip.removeEventListener('pointermove', move)
    grip.removeEventListener('lostpointercapture', end)
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('lostpointercapture', end)
}
const width = computed(() => `${clampPanelWidth(dragged.value ?? p.width.value, windowW.value)}px`)
</script>

<template>
  <aside
    ref="el"
    data-agent-panel
    class="tw:flex tw:flex-col tw:min-w-0 tw:bg-bg tw:border-r tw:border-border"
    :class="docked ? 'tw:relative tw:flex-none tw:h-full' : 'tw:fixed tw:left-0 tw:top-38 tw:bottom-24 tw:z-4000 tw:border tw:border-l-0 tw:border-border-2 tw:rounded-r-[12px] tw:[box-shadow:var(--shadow-menu)] tw:animate-[ChatPreview-slide_0.16s_ease-out]'"
    :style="{ width }"
  >
    <!-- its content at the window's scale (the frame — its width, the grip — in the window's pixels, as dragged) -->
    <div class="tw:flex-1 tw:min-h-0 tw:min-w-0 tw:flex tw:flex-col" :style="{ zoom: appZoom / 100 }">
      <AgentPanelHeader :room="room" @say="say" @home="(r) => void acts.open(r)" />
      <AgentsAtWork class="tw:mt-6" />
      <div v-if="room" class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:p-8">
        <ChatDocPane :key="`doc-${room.id}`" :room="room" @say="say" />
        <BlockChat :key="room.id" :src="src" fill />
      </div>
      <ChatRoomList v-else-if="p.tab.value === 'own'" :group-of="projectOf" :rooms="ownRooms" :picked="picked" :acts="acts" :sections="false" :notes="false" draft-key="agentpanel:own" empty="Чатов пока нет — карандаш в заголовке" @pick="(r) => p.show(r.id)" />
      <ChatRoomList v-else :rooms="chatRooms" :picked="picked" :acts="acts" draft-key="agentpanel:feed" empty="Чатов пока нет" @pick="(r) => p.show(r.id)" />
      <AgentPlaces v-if="!room" @say="say" />
      <p v-if="said" class="tw:flex-none tw:m-0 tw:py-6 tw:px-10 tw:border-t tw:border-border tw:text-muted tw:text-[12px]">{{ said }}</p>
    </div>
    <div class="tw:group/wgrip tw:absolute tw:top-0 tw:bottom-0 tw:-right-3 tw:flex tw:items-center tw:justify-center tw:w-7 tw:cursor-ew-resize tw:select-none tw:touch-none" title="Потяните — шире или уже" @pointerdown.prevent="onGrip">
      <span class="tw:w-3 tw:h-36 tw:rounded-[2px] tw:bg-border-2 tw:opacity-0 tw:group-hover/wgrip:opacity-100 tw:group-hover/wgrip:bg-accent"></span>
    </div>
  </aside>
</template>
